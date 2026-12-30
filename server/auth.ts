import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { randomBytes, timingSafeEqual, scrypt } from "node:crypto";
import { z } from "zod";
import { db, digest, Problem, origin } from "./core";
import { prefs } from "../shared/schema";
import type { User } from "@prisma/client";

declare global {
  namespace Express {
    interface Request {
      account: User;
      sessionHash: string;
    }
  }
}
const secret = () => randomBytes(32).toString("hex");
const derive = (pw: string, salt: string) =>
  new Promise<Buffer>((ok, bad) =>
    scrypt(pw, salt, 64, { N: 32768, maxmem: 64 * 1024 ** 2 }, (err, key) =>
      err ? bad(err) : ok(key),
    ),
  );
const name = z.string().trim().min(1).max(80);
const credentials = z.object({
  email: z.email().max(254).toLowerCase(),
  password: z.string().min(10).max(200),
});
const profile = (u: User) => ({
  name: u.name,
  email: u.email,
  settings: prefs.parse(u.settings),
});
const cookie = {
  httpOnly: true,
  sameSite: "strict" as const,
  secure: origin.startsWith("https:"),
  path: "/api",
};
const auth = Router();
auth.use(
  ["/register", "/login"],
  rateLimit({
    windowMs: 60000,
    limit: 25,
    message: { error: "Too many attempts. Try again in a minute." },
  }),
);
auth.post(["/register", "/login"], async (req, res) => {
  const { email, password } = credentials.parse(req.body);
  let user;
  if (req.path === "/register") {
    if (process.env.NODE_ENV === "production") {
      const expected = process.env.DEMO_INVITE_CODE;
      const supplied = req.body.invite;
      if (
        !expected ||
        typeof supplied !== "string" ||
        !timingSafeEqual(
          Buffer.from(digest(expected)),
          Buffer.from(digest(supplied)),
        )
      )
        throw new Problem(403, "A valid invitation is required for this demo.");
    }
    const salt = secret();
    const hashed = salt + ":" + (await derive(password, salt)).toString("hex");
    user = await db.$transaction(async (tx) => {
      if (process.env.NODE_ENV === "production") {
        await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(9041044488::bigint)`;
        if ((await tx.user.count()) >= 10)
          throw new Problem(429, "This invited demo is full.");
      }
      return tx.user.create({
        data: {
          email,
          name: name.parse(req.body.name),
          password: hashed,
        },
      });
    });
  } else {
    user = await db.user.findUnique({ where: { email } });
    const [salt, hash] = (
      user?.password || secret() + ":" + "0".repeat(128)
    ).split(":");
    if (
      !timingSafeEqual(
        await derive(password, salt),
        Buffer.from(hash, "hex"),
      ) ||
      !user
    )
      throw new Problem(401, "Check your email and password.");
  }
  const token = secret(),
    maxAge = 7 * 86400000;
  await db.session.deleteMany({ where: { expires: { lt: new Date() } } });
  await db.session.create({
    data: {
      hash: digest(token),
      expires: new Date(Date.now() + maxAge),
      userId: user.id,
    },
  });
  res.cookie("docsift", token, { ...cookie, maxAge }).json(profile(user));
});
auth.use(async (req, res, next) => {
  const token = req.headers.cookie?.match(
    /(?:^|;\s*)docsift=([a-f0-9]{64})(?:;|$)/,
  )?.[1];
  const session =
    token &&
    (await db.session.findUnique({
      where: { hash: digest(token) },
      include: { user: true },
    }));
  if (req.path === "/session" && req.method === "GET") {
    res.json({ signed: !!session && session.expires > new Date() });
    return;
  }
  if (!session || session.expires <= new Date())
    throw new Problem(401, "Sign in to continue.");
  req.account = session.user;
  req.sessionHash = session.hash;
  next();
});
auth.post("/logout", async (req, res) => {
  await db.session.deleteMany({ where: { hash: req.sessionHash } });
  res.clearCookie("docsift", cookie).json({});
});
auth.get("/me", (req, res) => {
  res.json(profile(req.account));
});
auth.put("/me", async (req, res) => {
  const data = z.object({ name, settings: prefs }).parse(req.body);
  res.json(
    profile(await db.user.update({ where: { id: req.account.id }, data })),
  );
});
export default auth;

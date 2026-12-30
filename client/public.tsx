import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { api, Logo } from "./common";
export { Public } from "./site";
export function Auth() {
  const register = useLocation().pathname === "/register";
  const nav = useNavigate();
  const [error, set] = useState("");
  const [busy, wait] = useState(false);
  return (
    <main className="auth">
      <Logo />
      <form
        className="box stack"
        onSubmit={async (e) => {
          e.preventDefault();
          wait(true);
          set("");
          try {
            await api(
              register ? "/register" : "/login",
              "POST",
              Object.fromEntries(new FormData(e.currentTarget)),
            );
            nav("/dashboard", { replace: true });
          } catch (e: any) {
            set(e.message);
          } finally {
            wait(false);
          }
        }}
      >
        <h2>{register ? "Create a workspace" : "Welcome back"}</h2>
        {register && (
          <label>
            Name
            <input name="name" autoComplete="name" maxLength={80} required />
          </label>
        )}
        <label>
          Email
          <input name="email" type="email" autoComplete="email" required />
        </label>
        <label>
          Password
          <input
            type="password"
            autoComplete={register ? "new-password" : "current-password"}
            minLength={10}
            maxLength={200}
            name="password"
            required
          />
          {register && <small>Use at least 10 characters.</small>}
        </label>
        {register && import.meta.env.PROD && (
          <label>
            Demo invitation
            <input name="invite" type="password" autoComplete="off" required />
            <small>
              Invite-only portfolio demo. Use sample documents, not personal or
              confidential files.
            </small>
          </label>
        )}
        {error && <div role="alert">{error}</div>}
        <button disabled={busy} className="primary">
          {busy ? "Please wait…" : register ? "Create account" : "Sign in"}{" "}
          <ArrowRight />
        </button>
        <Link className="accent" to={register ? "/login" : "/register"}>
          {register ? "Already registered? Sign in" : "Create a new account"}
        </Link>
      </form>
    </main>
  );
}

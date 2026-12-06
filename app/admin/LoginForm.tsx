"use client";

import { useActionState } from "react";
import { login } from "./actions";

export default function LoginForm() {
  const [state, action, pending] = useActionState(login, undefined);
  return (
    <form action={action} className="adm-login">
      <label className="field">
        Password
        <input type="password" name="password" autoComplete="current-password" required autoFocus />
      </label>
      {state?.error && <p className="adm-error" role="alert">{state.error}</p>}
      <button type="submit" className="btn btn-red" disabled={pending}>{pending ? "Checking…" : "Sign in"}</button>
    </form>
  );
}

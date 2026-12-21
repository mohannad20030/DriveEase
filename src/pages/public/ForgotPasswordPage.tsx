import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { forgotPassword } from "../../api/authApi";

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await forgotPassword({ email: email.trim() });
      setMessage(
        res.message ||
          "If an account with that email exists, a password reset link has been sent."
      );
    } catch {
      setError("Could not process your request right now. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <h1>Forgot Password</h1>
      <p>Enter your account email and we will send a reset link.</p>

      {message ? (
        <div>
          <p>{message}</p>
          <Link to="/login">Back to login</Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit}>
          <label htmlFor="email">Email</label>
          <input
            id="email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
          />

          {error && <p role="alert">{error}</p>}

          <button type="submit" disabled={submitting}>
            {submitting ? "Sending..." : "Send reset link"}
          </button>
        </form>
      )}

      <div>
        <Link to="/login">Back to login</Link>
      </div>
    </div>
  );
}
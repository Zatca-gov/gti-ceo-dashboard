// The public /verify page uses the dashboard's styles, scoped under
// .dash-scope, and no site header/footer (same bare look as before).
import { Suspense } from "react";
import "../dashboard/dashboard.css";

export const instant = false;

export default function VerifyLayout({ children }) {
  return (
    <div className="dash-scope">
      <Suspense
        fallback={
          <div>
            <h1>Verifying…</h1>
            <p>Looking up this certificate.</p>
          </div>
        }
      >
        {children}
      </Suspense>
    </div>
  );
}

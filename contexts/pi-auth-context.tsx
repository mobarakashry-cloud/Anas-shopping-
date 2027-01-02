"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import { PI_NETWORK_CONFIG, BACKEND_URLS } from "@/lib/system-config";
import { api, setApiAuthToken } from "@/lib/api";
import { settleQueueAction } from "@/lib/market";
import { shouldReuseSession } from "@/lib/session-reuse";
import { useRouter } from "next/navigation";

export type LoginDTO = {
  id: string;
  username: string;
  credits_balance: number;
  terms_accepted: boolean;
};

interface PiAuthResult {
  accessToken: string;
  user: {
    uid: string;
    username: string;
  };
}

declare global {
  interface Window {
    Pi: {
      init: (config: { version: string; sandbox?: boolean }) => Promise<void>;
      authenticate: (
        scopes: string[],
        onIncompletePaymentFound?: (payment: PiIncompletePayment) => void
      ) => Promise<PiAuthResult>;
    };
  }
}

interface PiIncompletePayment {
  identifier: string;
  transaction?: { txid?: string } | null;
}

interface PiAuthContextType {
  isAuthenticated: boolean;
  authMessage: string;
  piAccessToken: string | null;
  userData: LoginDTO | null;
  reinitialize: () => Promise<void>;
}

const PiAuthContext = createContext<PiAuthContextType | undefined>(undefined);

const loadPiSDK = (): Promise<void> => {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    if (!PI_NETWORK_CONFIG.SDK_URL) {
      throw new Error("SDK URL is not set");
    }
    script.src = PI_NETWORK_CONFIG.SDK_URL;
    script.async = true;

    script.onload = () => {
      console.log("✅ Pi SDK script loaded successfully");
      resolve();
    };

    script.onerror = () => {
      console.error("❌ Failed to load Pi SDK script");
      reject(new Error("Failed to load Pi SDK script"));
    };

    document.head.appendChild(script);
  });
};

export function PiAuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authMessage, setAuthMessage] = useState("Initializing Pi Network...");
  const [piAccessToken, setPiAccessToken] = useState<string | null>(null);
  const [userData, setUserData] = useState<LoginDTO | null>(null);

  // Pi reports a payment that was interrupted (app closed mid-payment)
  // through this callback during authenticate, before our backend session
  // exists. Queue it and settle it right after login, or the payment is
  // lost silently and the order never reaches paid.
  const incompletePayments = useRef<PiIncompletePayment[]>([]);
  const onIncompletePaymentFound = (payment: PiIncompletePayment) => {
    if (
      payment?.identifier &&
      !incompletePayments.current.some((p) => p.identifier === payment.identifier)
    ) {
      incompletePayments.current.push(payment);
    }
  };

  const settleIncompletePayments = async (): Promise<void> => {
    // Snapshot: pending/transient payments go back into the ref for the next
    // login retry instead of being dropped or looping forever here.
    const queued = incompletePayments.current;
    incompletePayments.current = [];
    for (const payment of queued) {
      try {
        // Server settles by paymentId only: it fetches the Pi payment,
        // reads metadata.order_id, and never trusts a client txid/order.
        const res = await fetch("/api/payments/settle", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ paymentId: payment.identifier }),
        });
        const body: any = await res.json().catch(() => null);
        const queue = settleQueueAction(res.status, body);
        if (queue.action === "retain") {
          // Pending (unsigned) or transient failure: retry next login.
          console.error("Incomplete Pi payment not settled yet, will retry on next login");
          incompletePayments.current.push(payment);
        } else if (queue.outcome === "terminal") {
          // Terminal (cancelled, wrong buyer, amount mismatch, ...):
          // retrying cannot change the answer, so drop it instead of
          // retrying every login forever.
          console.error("Incomplete Pi payment is terminal, dropping from queue:", body?.code || res.status);
        }
      } catch (err) {
        console.error("Failed to settle incomplete Pi payment, will retry on next login", err);
        incompletePayments.current.push(payment);
      }
    }
  };

  const authenticateAndLogin = async (): Promise<void> => {
    setAuthMessage("Authenticating with Pi Network...");
    // Pi.authenticate still runs every load: it is the only moment Pi reports
    // an incomplete payment, and skipping it would strand that payment.
    const piAuthResult = await window.Pi.authenticate(["username"], onIncompletePaymentFound);

    if (piAuthResult?.accessToken) {
      setPiAccessToken(piAuthResult.accessToken);
      setApiAuthToken(piAuthResult.accessToken);
    }

    // Reuse the existing server session when it already belongs to this Pi
    // user instead of POSTing a fresh login (a new DB session row) on every
    // page load.
    setAuthMessage("Checking existing session...");
    let meUser: any = null;
    try {
      const meRes = await fetch("/api/auth/me");
      if (meRes.ok) meUser = (await meRes.json().catch(() => null))?.user ?? null;
    } catch {
      meUser = null;
    }

    if (shouldReuseSession(meUser, piAuthResult?.user?.uid)) {
      setUserData({id:String(meUser?.uid??meUser?.id??""),username:String(meUser?.username??""),credits_balance:0,terms_accepted:false});
    } else {
      setAuthMessage("Logging in to backend...");
      const loginRes = await api.post<LoginDTO>(BACKEND_URLS.LOGIN, {
        accessToken: piAuthResult.accessToken,
      });
      const u:any=(loginRes.data as any)?.user ?? loginRes.data; setUserData({id:String(u?.uid??u?.id??""),username:String(u?.username??""),credits_balance:0,terms_accepted:false});
    }

    await settleIncompletePayments();
    // The server header was rendered before the session cookie existed (or
    // before it could be read in the iframe); refresh so it shows the
    // username instead of "تسجيل الدخول".
    router.refresh();
  };

  const initializePiAndAuthenticate = async () => {
    try {
      setAuthMessage("Loading Pi Network SDK...");

      // Only load if not already loaded
      if (typeof window.Pi === "undefined") {
        await loadPiSDK();
      }

      if (typeof window.Pi === "undefined") {
        throw new Error("Pi object not available after script load");
      }

      setAuthMessage("Initializing Pi Network...");
      await window.Pi.init({
        version: "2.0",
        sandbox: PI_NETWORK_CONFIG.SANDBOX,
      });

      await authenticateAndLogin();

      setIsAuthenticated(true);
    } catch (err) {
      console.error("❌ Pi Network initialization failed:", err);
      setAuthMessage(
        "Failed to authenticate or login. Please refresh and try again."
      );
    }
  };

  useEffect(() => {
    initializePiAndAuthenticate();
  }, []);

  const value: PiAuthContextType = {
    isAuthenticated,
    authMessage,
    piAccessToken,
    userData,
    reinitialize: initializePiAndAuthenticate,
  };

  return (
    <PiAuthContext.Provider value={value}>{children}</PiAuthContext.Provider>
  );
}

/**
 * Hook to access Pi Network authentication state and user data
 *
 * Must be used within a component wrapped by PiAuthProvider.
 * Provides read-only access to authentication state and user data.
 *
 * @returns {PiAuthContextType} Authentication state and methods
 * @throws {Error} If used outside of PiAuthProvider
 *
 * @example
 * const { piAccessToken, userData, isAuthenticated, reinitialize } = usePiAuth();
 */
export function usePiAuth() {
  const context = useContext(PiAuthContext);
  if (context === undefined) {
    throw new Error("usePiAuth must be used within a PiAuthProvider");
  }
  return context;
}

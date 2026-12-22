import { useCallback, useEffect, useState } from "react";
import "./day/session";
import { clearSession, storedSession } from "./auth";
import { JournalProvider, onUnauthorized } from "./day/data";
import { Intro } from "./Intro";
import { SignIn } from "./screens/SignIn";
import { Shell } from "./shell/Shell";
import { StoreProvider } from "./store";
import { ToastProvider } from "./ui";

/** Jedna sesja dla całej aplikacji: wydatki i dziennik czytają ten sam token z jednego logowania. */
export function App() {
  const [signedIn, setSignedIn] = useState(() => storedSession() !== null);
  const onSignedOut = useCallback(() => {
    clearSession();
    setSignedIn(false);
    window.history.replaceState(null, "", `${window.location.pathname}#/dzien`);
  }, []);

  useEffect(() => {
    if (!signedIn) return;
    const off = onUnauthorized(onSignedOut);
    return () => {
      off();
    };
  }, [signedIn, onSignedOut]);

  return (
    <ToastProvider>
      {signedIn ? (
        <StoreProvider onSignedOut={onSignedOut}>
          <JournalProvider>
            <Shell />
          </JournalProvider>
        </StoreProvider>
      ) : (
        <SignIn onSignedIn={() => setSignedIn(true)} />
      )}
      <Intro />
    </ToastProvider>
  );
}

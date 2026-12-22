import { validSession } from "@/auth";
import { setTokenRefresher, setTokenSource } from "@/day/data";

setTokenSource(async () => (await validSession())?.idToken ?? null);
setTokenRefresher(async () => (await validSession(true))?.idToken ?? null);

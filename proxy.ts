import { auth } from "./lib/auth";

// The SDK bypasses verifier exchange on loginUrl. The public home page
// must still exchange the Google callback before the garage fetch runs.
export default auth.middleware({ publicRoutes: ["/"] });
export const config = { matcher: ["/"] };

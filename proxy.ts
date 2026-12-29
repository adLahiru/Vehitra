import { auth } from "./lib/auth";
export default auth.middleware({ loginUrl: "/", publicRoutes: ["/"] });
export const config = { matcher: ["/"] };

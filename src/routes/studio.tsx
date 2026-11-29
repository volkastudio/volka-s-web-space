import { createFileRoute, redirect } from "@tanstack/react-router";

/**
 * The /studio page has been removed. This stub only keeps old links working by sending
 * visitors to the studio section of the home page.
 * To remove it for good: delete this file and let the dev server regenerate routeTree.gen.ts.
 */
export const Route = createFileRoute("/studio")({
  beforeLoad: () => {
    throw redirect({ to: "/", hash: "about", statusCode: 301 });
  },
});

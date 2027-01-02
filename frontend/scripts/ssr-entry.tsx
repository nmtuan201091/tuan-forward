import React from "react";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PublicSitePage } from "../src/pages/PublicSitePage";
import { PublicQuotePage } from "../src/pages/PublicQuotePage";

export function renderPublic(route: string): string {
  const Component = route === "/quote-request" ? PublicQuotePage : PublicSitePage;
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderToString(
    React.createElement(QueryClientProvider, { client: queryClient },
      React.createElement(MemoryRouter, { initialEntries: [route] },
        React.createElement(Component),
      ),
    ),
  );
}

import React from "react";
import ReactDOM from "react-dom/client";
import { RouterProvider } from "react-router-dom";

import { ThemeProvider } from "./components/theme/ThemeProvider";
import { ActionFeedbackProvider } from "./components/ui/ActionFeedbackProvider";
import { router } from "./router";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ThemeProvider>
      <ActionFeedbackProvider>
        <RouterProvider router={router} />
      </ActionFeedbackProvider>
    </ThemeProvider>
  </React.StrictMode>,
);

import React from "react";
import { BrowserRouter } from "react-router-dom";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.jsx";
import { AuthProvider } from "./context/AuthContext.jsx";
import { AppProvider } from "./context/AppContext.jsx";
import { CurrencyProvider } from "./context/CurrencyContext.jsx";
import { OrgSettingsProvider } from "./context/OrgSettingsContext.jsx";
import ErrorBoundary from "./components/ErrorBoundary.jsx";

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ErrorBoundary>
      <AuthProvider>
        <OrgSettingsProvider>
        <AppProvider>
          <CurrencyProvider>
            <BrowserRouter
              future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
            >
              <App />
            </BrowserRouter>
          </CurrencyProvider>
        </AppProvider>
        </OrgSettingsProvider>
      </AuthProvider>
    </ErrorBoundary>
  </React.StrictMode>,
);

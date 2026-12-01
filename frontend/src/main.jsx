import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.jsx";
import { ThemeProvider } from "./ThemeContext.jsx";
import { AppSettingsProvider } from "./AppSettingsContext.jsx";
import { AuthProvider } from "./AuthContext.jsx";
import { MetaProvider } from "./MetaContext.jsx";
import { UnreadProvider } from "./UnreadContext.jsx";
import { NotificationProvider } from "./NotificationContext.jsx";
import "./index.css";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BrowserRouter>
      <ThemeProvider>
        <AppSettingsProvider>
        <AuthProvider>
          <MetaProvider>
            <UnreadProvider>
              <NotificationProvider>
                <App />
              </NotificationProvider>
            </UnreadProvider>
          </MetaProvider>
        </AuthProvider>
        </AppSettingsProvider>
      </ThemeProvider>
    </BrowserRouter>
  </StrictMode>
);

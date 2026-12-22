import React, { useState, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import Login from "./Login";
import Signup from "./Signup";
import ForgotPassword from "./ForgotPassword";
import { Building2, Layers3, ArrowUpRight } from "lucide-react";

const MODES = ["login", "signup", "forgot-password"];

const AuthPortal = () => {
  const location = useLocation();
  const navigate = useNavigate();

  // Determine mode from path
  const getModeFromPath = (path) => {
    if (path === "/signup") return "signup";
    if (path === "/forgot-password") return "forgot-password";
    return "login";
  };

  const [mode, setMode] = useState(() => getModeFromPath(location.pathname));
  const modeRef = useRef(mode);

  useEffect(() => {
    const newMode = getModeFromPath(location.pathname);
    modeRef.current = newMode;
    setMode(newMode);
  }, [location.pathname]);

  const switchMode = (newMode) => {
    if (newMode === modeRef.current) return;
    modeRef.current = newMode;
    setMode(newMode);

    // Update browser URL
    const targetPath = newMode === "signup" ? "/signup" : newMode === "forgot-password" ? "/forgot-password" : "/";
    navigate(targetPath, { replace: true });
  };

  const activeIndex = MODES.indexOf(mode);

  // Positional slide classes: panels stay mounted (preserving typed input) and
  // slide left/right based on their position relative to the active tab.
  const slideClass = (m) => {
    const offset = MODES.indexOf(m) - activeIndex;
    if (offset === 0) {
      return "opacity-100 translate-x-0 visible relative z-20 pointer-events-auto";
    }
    return `opacity-0 invisible absolute top-0 left-0 w-full z-10 pointer-events-none ${offset < 0 ? "-translate-x-12" : "translate-x-12"
      }`;
  };

  return (
    <div className="h-screen w-screen overflow-hidden bg-slate-100/80 flex flex-col lg:flex-row relative font-sans">
      {/* Background Animated Gradient Accents */}
      <div className="absolute -top-8 -left-8 w-[26rem] h-[26rem] bg-indigo-300/40 rounded-full blur-3xl pointer-events-none auth-float"></div>
      <div className="absolute -bottom-12 -right-8 w-[26rem] h-[26rem] bg-blue-300/40 rounded-full blur-3xl pointer-events-none auth-float-delayed"></div>

      <div className="relative z-10 hidden h-full shrink-0 flex-col justify-between overflow-hidden bg-slate-950 p-10 text-white lg:flex lg:w-[42%] xl:w-[40%] xl:p-14">
        <div aria-hidden="true" className="pointer-events-none absolute -right-32 top-1/4 h-96 w-96 rounded-full bg-indigo-600/30 blur-3xl"></div>
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-40 -left-20 h-80 w-80 rounded-full bg-blue-500/20 blur-3xl"></div>

        <div className="relative flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-indigo-700">
            <Building2 className="h-6 w-6" />
          </div>
          <span className="text-xl font-bold tracking-tight">Ping</span>
        </div>

        <div className="relative max-w-md">
          <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-2xl border border-white/15 bg-white/10">
            <Layers3 className="h-6 w-6 text-indigo-200" />
          </div>
          <p className="mb-4 text-xs font-semibold uppercase tracking-[0.2em] text-indigo-300">One connected workspace</p>
          <h2 className="text-4xl font-semibold leading-tight tracking-tight xl:text-5xl">Work better,<br />together.</h2>
          <p className="mt-5 max-w-xs text-sm leading-6 text-slate-300">Your people, operations and decisions in one place.</p>
          <div aria-hidden="true" className="mt-10 flex items-center gap-3 text-xs font-medium text-indigo-200">
            <span className="h-px w-12 bg-indigo-400"></span>
            Made for the way you work <ArrowUpRight className="h-4 w-4" />
          </div>
        </div>

        <p className="relative text-xs text-slate-400">A clearer way to move work forward.</p>
      </div>

      {/* Right Side: Form Area — fills remaining width/height, scrolls internally if content overflows */}
      <div className="flex-1 h-full overflow-y-auto bg-white relative z-10">
        <div className="min-h-full flex flex-col justify-center px-6 sm:px-10 lg:px-16 xl:px-24 py-8 sm:py-10">
          <div className="w-full max-w-md mx-auto flex flex-col flex-1">
            {/* Mobile Brand Header */}
            <div className="flex lg:hidden items-center gap-3 mb-6 auth-fade-up">
              <div className="w-10 h-10 rounded-xl bg-indigo-600 shadow-lg shadow-indigo-600/30 flex items-center justify-center">
                <Building2 className="w-5 h-5 text-white" />
              </div>
              <div>
                <h1 className="text-base font-black tracking-tight text-slate-900">
                  Ping
                </h1>
                <p className="text-[11px] text-slate-500">Your workspace</p>
              </div>
            </div>

            {/* Sliding Container — panels stay mounted (preserving form state) and slide
                horizontally with a fade based on their position vs the active tab */}
            <div className="flex-grow flex flex-col justify-center relative py-4">
              <div
                aria-hidden={activeIndex !== 0}
                className={`w-full transform transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${slideClass("login")}`}
              >
                <Login onSwitchMode={switchMode} isEmbedded={true} />
              </div>

              <div
                aria-hidden={activeIndex !== 1}
                className={`w-full transform transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${slideClass("signup")}`}
              >
                <Signup onSwitchMode={switchMode} isEmbedded={true} />
              </div>

              <div
                aria-hidden={activeIndex !== 2}
                className={`w-full transform transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${slideClass("forgot-password")}`}
              >
                <ForgotPassword onSwitchMode={switchMode} isEmbedded={true} />
              </div>
            </div>

            {/* Footer note */}
            <div className="pt-4 border-t border-slate-100 mt-6 text-center text-xs text-slate-400">
              © {new Date().getFullYear()} Ping. All rights reserved.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AuthPortal;

// src/components/PrivateRoute.jsx
import React from "react";
import PropTypes from "prop-types";
import { Navigate } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import { useConnectivity } from "../hooks/useConnectivity";

const PrivateRoute = ({ children }) => {
  const { isAuthenticated, loading, authUnavailable, checkAuth } = useAuth();
  const connectivity = useConnectivity();

  // Wait for auth to finish loading
  if (loading) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-gradient-to-br from-blue-50 to-gray-50">
        <div className="flex flex-col items-center justify-center gap-4">
          {/* Spinner */}
          <div className="relative w-16 h-16">
            <div className="absolute inset-0 rounded-full border-4 border-gray-200"></div>
            <div className="absolute inset-0 rounded-full border-4 border-transparent border-t-blue-600 border-r-blue-500 animate-spin"></div>
          </div>
          {/* Loading Text */}
          <p className="text-gray-600 font-medium text-lg">
            Loading your workspace.....
          </p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated && authUnavailable) {
    if (connectivity !== "online") return null;
    return (
      <div className="p-6" role="alert">
        <p>Unable to verify your session.</p>
        <button
          type="button"
          onClick={checkAuth}
          className="mt-2 text-blue-600 underline"
        >
          Retry
        </button>
      </div>
    );
  }

  // If user is not authenticated, redirect to login page
  if (!isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  // User is authenticated, render children
  return children;
};

PrivateRoute.propTypes = {
  children: PropTypes.node.isRequired,
};

export default PrivateRoute;

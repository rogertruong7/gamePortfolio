import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { trackPageView } from "./visitLog.js";

const RouteWatch = () => {
  const { pathname } = useLocation();

  useEffect(() => {
    trackPageView(pathname);
  }, [pathname]);

  return null;
};

export default RouteWatch;

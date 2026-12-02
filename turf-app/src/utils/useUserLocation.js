import { useCallback, useState } from "react";

// Browser geolocation as a hook.
// status: idle | loading | granted | denied | unsupported
export function useUserLocation() {
  const [location, setLocation] = useState(null);
  const [status, setStatus] = useState("idle");

  const request = useCallback(() => {
    if (!("geolocation" in navigator)) {
      setStatus("unsupported");
      return;
    }
    setStatus("loading");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setStatus("granted");
      },
      () => setStatus("denied"),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 5 * 60 * 1000 }
    );
  }, []);

  return { location, status, request };
}

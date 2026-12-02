import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api } from "../utils/api";
import { useAuth } from "./AuthContext";

const DataContext = createContext(null);

// All data now lives on the backend. This context keeps an in-memory copy for the pages
// to render, and every action below calls the API and then refreshes the affected lists.
// Actions return the result on success, or null after showing the server's error message.
export function DataProvider({ children }) {
  const { user } = useAuth();
  const userId = user?.id || null;

  const [turfs, setTurfs] = useState([]);
  const [players, setPlayers] = useState([]);
  const [teams, setTeams] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [connections, setConnections] = useState([]);
  const [ratings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [serverError, setServerError] = useState("");

  const load = useCallback(async (what) => {
    const jobs = {
      turfs: () => api("/turfs").then(setTurfs),
      players: () => api("/players").then(setPlayers),
      teams: () => api("/teams").then(setTeams),
      bookings: () => api("/bookings").then(setBookings),
      connections: () => api("/connections").then(setConnections),
    };
    try {
      await Promise.all(what.map((k) => jobs[k]()));
      setServerError("");
    } catch (e) {
      if (e.status === 0) setServerError(e.message);
    }
  }, []);

  // Public data on start; private data (bookings, requests) whenever someone logs in/out.
  useEffect(() => {
    load(["turfs", "players", "teams"]).finally(() => setLoading(false));
  }, [load]);

  useEffect(() => {
    if (userId) load(["bookings", "connections"]);
    else {
      setBookings([]);
      setConnections([]);
    }
  }, [userId, load]);

  // Run an API action; on failure show the message and return null.
  async function act(fn, refresh = []) {
    try {
      const result = await fn();
      if (refresh.length) await load(refresh);
      return result ?? true;
    } catch (e) {
      alert(e.message);
      return null;
    }
  }

  const addTurf = (turf) => act(() => api("/turfs", { method: "POST", body: turf }), ["turfs"]);
  const updateTurf = (id, updates) => act(() => api(`/turfs/${id}`, { method: "PUT", body: updates }), ["turfs"]);
  const removeTurf = (id) => act(() => api(`/turfs/${id}`, { method: "DELETE" }), ["turfs"]);

  const addPlayer = (player) => act(() => api("/players", { method: "POST", body: player }), ["players"]);
  const addTeam = (team) => act(() => api("/teams", { method: "POST", body: team }), ["teams"]);
  const removeTeam = (id) => act(() => api(`/teams/${id}`, { method: "DELETE" }), ["teams", "connections"]);
  const removeTeamMember = (teamId, memberId) =>
    act(() => api(`/teams/${teamId}/members/${memberId}`, { method: "DELETE" }), ["teams"]);

  const addBooking = (b) => act(() => api("/bookings", { method: "POST", body: b }), ["bookings"]);
  const cancelBooking = (id) => act(() => api(`/bookings/${id}/cancel`, { method: "POST" }), ["bookings"]);

  const rateEntity = ({ targetType, targetId, stars, comment }) =>
    act(() => api("/ratings", { method: "POST", body: { targetType, targetId, stars, comment } }), ["players", "teams"]);

  const addConnection = ({ type, targetId }) =>
    act(() => api("/connections", { method: "POST", body: { type, targetId } }), ["connections"]);
  // Accepting adds the person to a roster on the server, so refresh teams too.
  const updateConnectionStatus = (id, status) =>
    act(() => api(`/connections/${id}`, { method: "PATCH", body: { status } }), ["connections", "teams"]);
  const markConnectionRated = (id) => updateConnectionStatus(id, "rated");

  return (
    <DataContext.Provider
      value={{
        turfs, players, teams, bookings, ratings, connections, loading,
        addTurf, updateTurf, removeTurf,
        addPlayer, addTeam, removeTeam, removeTeamMember,
        addBooking, cancelBooking, rateEntity,
        addConnection, markConnectionRated, updateConnectionStatus,
      }}
    >
      {serverError && <div className="server-banner">⚠ {serverError}</div>}
      {children}
    </DataContext.Provider>
  );
}

export function useData() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error("useData must be used within DataProvider");
  return ctx;
}

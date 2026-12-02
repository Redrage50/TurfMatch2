import { useEffect, useMemo, useState } from "react";
import { useData } from "../context/DataContext";
import { useAuth } from "../context/AuthContext";
import { useNavigate } from "react-router-dom";
import { SPORTS, positionsFor } from "../data/sports";
import PersonCard from "../components/PersonCard";
import RateEntityModal from "../components/RateEntityModal";
import Modal from "../components/Modal";
import { recommendPlayers, recommendOpponents, recommendTeamsForPlayer, openRolesFor } from "../utils/recommend";

export default function Recruitment() {
  const { players, teams, connections, rateEntity, addConnection } = useData();
  const { user } = useAuth();
  const navigate = useNavigate();

  const isPlayerRole = user?.role === "player";

  const [tab, setTab] = useState("solo"); // solo | team — only relevant for captains/guests
  const [sport, setSport] = useState("Football");
  const [position, setPosition] = useState("all");
  const [area, setArea] = useState("all");
  const [rateTarget, setRateTarget] = useState(null); // { entity, type }
  const [recruitInfo, setRecruitInfo] = useState(null); // { message }

  const positions = positionsFor(sport);

  // Reset the position filter whenever the sport changes, since positions differ per sport.
  useEffect(() => {
    setPosition("all");
  }, [sport]);

  const areas = useMemo(
    () => ["all", ...new Set([...players.map((p) => p.area), ...teams.map((t) => t.area)])],
    [players, teams]
  );

  const filteredPlayers = useMemo(() => {
    return players.filter((p) => {
      const matchSport = p.sport === sport;
      const matchPos = position === "all" || p.position === position;
      const matchArea = area === "all" || p.area === area;
      return matchSport && matchPos && matchArea;
    });
  }, [players, sport, position, area]);

  const filteredTeams = useMemo(() => {
    return teams.filter((t) => {
      const matchSport = t.sport === sport;
      const matchPos = position === "all" || t.lookingFor.includes(position);
      const matchArea = area === "all" || t.area === area;
      return matchSport && matchPos && matchArea;
    });
  }, [teams, sport, position, area]);

  // AI suggestions are for captains who have enrolled a team.
  const myTeam = !isPlayerRole && user?.profileId ? teams.find((t) => t.id === user.profileId) : null;

  const myPlayer = isPlayerRole && user?.profileId ? players.find((p) => p.id === user.profileId) : null;

  // All suggestions follow the selected sport tab.
  const suggestedPlayers = useMemo(
    () => (myTeam ? recommendPlayers(myTeam, players, connections || [], sport).slice(0, 3) : []),
    [myTeam, players, connections, sport]
  );
  const suggestedOpponents = useMemo(
    () => (myTeam ? recommendOpponents(myTeam, teams, connections || [], user?.id, sport).slice(0, 3) : []),
    [myTeam, teams, connections, user, sport]
  );
  const suggestedTeams = useMemo(
    () =>
      isPlayerRole && user
        ? recommendTeamsForPlayer(myPlayer, teams, connections || [], user.id, sport).slice(0, 3)
        : [],
    [isPlayerRole, user, myPlayer, teams, connections, sport]
  );

  function requireAuth() {
    if (!user) {
      navigate("/login");
      return false;
    }
    return true;
  }

  async function handleRecruitPlayer(entity) {
    if (!requireAuth()) return;
    if (!user.profileId) {
      navigate("/enroll/team");
      return;
    }
    const myTeam = teams.find((t) => t.id === user.profileId);
    const sent = await addConnection({ type: "player", targetId: entity.id });
    if (!sent) return;
    setRecruitInfo({
      message: `An offer to join ${myTeam ? myTeam.name : "your team"} has been sent to ${entity.name}. They'll need to accept it before they're added to your roster.`,
    });
  }

  async function handleChallengeTeam(entity) {
    if (!requireAuth()) return;
    const sent = await addConnection({ type: "team", targetId: entity.id });
    if (!sent) return;
    setRecruitInfo({ message: `A match request has been sent to ${entity.name}.` });
  }

  async function handleRequestJoin(entity) {
    if (!requireAuth()) return;
    const sent = await addConnection({ type: "join", targetId: entity.id });
    if (!sent) return;
    setRecruitInfo({
      message: `Your request to join ${entity.name} has been sent to their captain.`,
    });
  }

  function handleRate(entity, type) {
    if (!requireAuth()) return;
    setRateTarget({ entity, type });
  }

  async function submitRating({ stars, comment }) {
    const saved = await rateEntity({
      targetType: rateTarget.type,
      targetId: rateTarget.entity.id,
      stars,
      comment,
    });
    if (saved) setRateTarget(null);
  }

  return (
    <div className="page-container page-main">
      <div className="section-head" style={{ marginTop: 8 }}>
        <div>
          <h2 className="section-title">{isPlayerRole ? "Find a Team" : "Find Players & Teams"}</h2>
          <p className="text-muted text-sm mt-8">
            {isPlayerRole
              ? "Browse teams recruiting for your position and request to join. Rate them once you've played together."
              : "Recruit solo players by the position you're short on, or challenge another team to a match. Rate them once you've played."}
          </p>
        </div>
        {!isPlayerRole && (
          <div className="tabs">
            <button className={"tab-btn" + (tab === "solo" ? " active" : "")} onClick={() => setTab("solo")}>
              Solo Players
            </button>
            <button className={"tab-btn" + (tab === "team" ? " active" : "")} onClick={() => setTab("team")}>
              Team Matchmaking
            </button>
          </div>
        )}
      </div>

      <div className="tabs" style={{ marginTop: 4 }}>
        {SPORTS.map((s) => (
          <button key={s} className={"tab-btn" + (sport === s ? " active" : "")} onClick={() => setSport(s)}>
            {s}
          </button>
        ))}
      </div>

      <div className="filter-row">
        <button className={"filter-pill" + (position === "all" ? " active" : "")} onClick={() => setPosition("all")}>
          All roles
        </button>
        {positions.map((pos) => (
          <button
            key={pos}
            className={"filter-pill" + (position === pos ? " active" : "")}
            onClick={() => setPosition(pos)}
          >
            {pos}
          </button>
        ))}
      </div>

      <div className="search-field" style={{ maxWidth: 220, marginTop: 6 }}>
        <label htmlFor="area-filter" className="text-sm text-muted" style={{ fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em", fontSize: 11 }}>
          Area
        </label>
        <select
          id="area-filter"
          value={area}
          onChange={(e) => setArea(e.target.value)}
          style={{ border: "1.5px solid var(--line-soft)", borderRadius: 8, padding: "9px 12px", marginTop: 4 }}
        >
          {areas.map((a) => (
            <option key={a} value={a}>
              {a === "all" ? "All Mumbai" : a}
            </option>
          ))}
        </select>
      </div>

      {!isPlayerRole && user && !myTeam && (
        <div className="ai-panel">
          <span className="ai-badge">✨ AI suggestions</span>{" "}
          <span className="muted">
            Enroll your team to get player and opponent suggestions tailored to your open roles.
          </span>
        </div>
      )}

      {myTeam && tab === "solo" && (
        <div className="ai-panel">
          <div className="ai-panel-head">
            <span className="ai-badge">✨ AI recommended for {myTeam.name}</span>
            <span className="muted">
              {sport === myTeam.sport
                ? `Your open roles: ${openRolesFor(myTeam).join(", ") || "none listed"}`
                : `Top ${sport} players near ${myTeam.area}`}
            </span>
          </div>
          {suggestedPlayers.length === 0 ? (
            <p className="muted">No matching {sport} players right now.</p>
          ) : (
            <div className="grid">
              {suggestedPlayers.map((m) => (
                <PersonCard
                  key={m.entity.id}
                  entity={m.entity}
                  type="player"
                  match={m}
                  actionLabel="Recruit"
                  onRecruit={handleRecruitPlayer}
                  onRate={handleRate}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {myTeam && tab === "team" && (
        <div className="ai-panel">
          <div className="ai-panel-head">
            <span className="ai-badge">✨ AI recommended opponents</span>
            <span className="muted">Similar skill, nearby, ready to play</span>
          </div>
          {suggestedOpponents.length === 0 ? (
            <p className="muted">No other {sport} teams to suggest yet.</p>
          ) : (
            <div className="grid">
              {suggestedOpponents.map((m) => (
                <PersonCard
                  key={m.entity.id}
                  entity={m.entity}
                  type="team"
                  match={m}
                  actionLabel="Request Match"
                  onRecruit={handleChallengeTeam}
                  onRate={handleRate}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {isPlayerRole && user && (
        <div className="ai-panel">
          <div className="ai-panel-head">
            <span className="ai-badge">✨ AI recommended teams for you</span>
            <span className="muted">
              {myPlayer
                ? `Matched to your ${myPlayer.sport === sport ? myPlayer.position + " role" : "profile"} in ${sport}`
                : "Complete your player profile for position-based matches"}
            </span>
          </div>
          {suggestedTeams.length === 0 ? (
            <p className="muted">No {sport} teams to suggest right now.</p>
          ) : (
            <div className="grid">
              {suggestedTeams.map((m) => (
                <PersonCard
                  key={m.entity.id}
                  entity={m.entity}
                  type="team"
                  match={m}
                  actionLabel="Request to Join"
                  onRecruit={handleRequestJoin}
                  onRate={handleRate}
                />
              ))}
            </div>
          )}
        </div>
      )}

      <div style={{ marginTop: 24 }}>
        {isPlayerRole ? (
          filteredTeams.length === 0 ? (
            <div className="empty-state">
              <h3>No teams found</h3>
              <p>Try a different role, area, or sport.</p>
            </div>
          ) : (
            <div className="grid">
              {filteredTeams.map((t) => (
                <PersonCard
                  key={t.id}
                  entity={t}
                  type="team"
                  actionLabel="Request to Join"
                  onRecruit={handleRequestJoin}
                  onRate={handleRate}
                />
              ))}
            </div>
          )
        ) : tab === "solo" ? (
          filteredPlayers.length === 0 ? (
            <div className="empty-state">
              <h3>No players found</h3>
              <p>Try a different role, area, or sport.</p>
            </div>
          ) : (
            <div className="grid">
              {filteredPlayers.map((p) => (
                <PersonCard
                  key={p.id}
                  entity={p}
                  type="player"
                  actionLabel="Recruit"
                  onRecruit={handleRecruitPlayer}
                  onRate={handleRate}
                />
              ))}
            </div>
          )
        ) : filteredTeams.length === 0 ? (
          <div className="empty-state">
            <h3>No teams found</h3>
            <p>Try a different role need, area, or sport.</p>
          </div>
        ) : (
          <div className="grid">
            {filteredTeams.map((t) => (
              <PersonCard
                key={t.id}
                entity={t}
                type="team"
                actionLabel="Request Match"
                onRecruit={handleChallengeTeam}
                onRate={handleRate}
              />
            ))}
          </div>
        )}
      </div>

      {rateTarget && (
        <RateEntityModal
          entity={rateTarget.entity}
          type={rateTarget.type}
          onClose={() => setRateTarget(null)}
          onSubmit={submitRating}
        />
      )}

      {recruitInfo && (
        <Modal title="Request sent!" onClose={() => setRecruitInfo(null)}>
          <p className="text-sm">
            {recruitInfo.message} You'll find it under <strong>My Matches</strong>, where you can
            track its status and rate them after you play.
          </p>
          <div className="modal-close-row">
            <button className="btn btn-primary btn-sm" onClick={() => setRecruitInfo(null)}>
              Got it
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

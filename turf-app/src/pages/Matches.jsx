import { useMemo, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useData } from "../context/DataContext";
import RateEntityModal from "../components/RateEntityModal";

function statusLabel(c) {
  if (c.status === "rated") return "Rated";
  if (c.status === "accepted") return "Accepted";
  if (c.status === "declined") return "Declined";
  if (c.type === "team") return "Request Sent";
  return "Pending";
}

export default function Matches() {
  const { user } = useAuth();
  const {
    bookings,
    connections,
    players,
    teams,
    rateEntity,
    markConnectionRated,
    cancelBooking,
    updateConnectionStatus,
  } = useData();
  const [rateFor, setRateFor] = useState(null); // connection

  const isCaptain = user.role === "captain";
  const isPlayer = user.role === "player";

  const myBookings = useMemo(() => bookings.filter((b) => b.userId === user.id), [bookings, user]);

  // Captain's own outbound recruitment activity
  const recruitedPlayers = useMemo(
    () => connections.filter((c) => c.type === "player" && c.byUserId === user.id),
    [connections, user]
  );
  const teamChallenges = useMemo(
    () => connections.filter((c) => c.type === "team" && c.byUserId === user.id),
    [connections, user]
  );
  // Requests other players have sent to join the captain's own team
  const incomingJoinRequests = useMemo(
    () => connections.filter((c) => c.type === "join" && c.targetId === user.profileId),
    [connections, user]
  );

  // Player's outbound join requests to teams
  const myJoinRequests = useMemo(
    () => connections.filter((c) => c.type === "join" && c.byUserId === user.id),
    [connections, user]
  );
  // Recruitment offers a captain has sent to this player
  const incomingOffers = useMemo(
    () => connections.filter((c) => c.type === "player" && c.targetId === user.profileId),
    [connections, user]
  );

  function handleCancel(bookingId) {
    if (confirm("Cancel this booking?")) {
      cancelBooking(bookingId);
    }
  }

  // Accepting is just a status change: the server adds the person to the roster
  // (and refuses if the team is already full).
  const handleAcceptJoin = (c) => updateConnectionStatus(c.id, "accepted");
  const handleAcceptOffer = (c) => updateConnectionStatus(c.id, "accepted");

  // Demo helper: sample players have no login, so the server lets the sender answer for them.
  const simulatePlayerAnswer = (c, _entity, accept) =>
    updateConnectionStatus(c.id, accept ? "accepted" : "declined");

  function findPlayer(id) {
    return players.find((p) => p.id === id);
  }
  function findTeam(id) {
    return teams.find((t) => t.id === id);
  }

  function openRate(connection, entity, type) {
    setRateFor({ connection, entity, type });
  }

  async function submitRating({ stars, comment }) {
    const { connection, entity, type } = rateFor;
    const saved = await rateEntity({ targetType: type, targetId: entity.id, stars, comment });
    if (!saved) return;
    await markConnectionRated(connection.id);
    setRateFor(null);
  }

  return (
    <div className="page-container page-main">
      <h2 className="section-title">My Matches</h2>
      <p className="text-muted text-sm mt-8">
        Your turf bookings{isCaptain && ", recruitment activity, and incoming join requests"}
        {isPlayer && ", recruitment offers from captains, and teams you've asked to join"}.
      </p>

      {/* Turf bookings — everyone */}
      <div className="section-head" style={{ marginTop: 28 }}>
        <h3 style={{ fontSize: 18 }}>Turf Bookings</h3>
        <span className="section-count">{myBookings.length}</span>
      </div>
      {myBookings.length === 0 ? (
        <div className="empty-state">
          <h3>No bookings yet</h3>
          <p>Head to the home page to book a turf slot.</p>
        </div>
      ) : (
        myBookings
          .slice()
          .reverse()
          .map((b) => (
            <div key={b.id} className="match-row">
              <div>
                <strong>{b.turfName}</strong>
                <div className="text-sm text-muted mono">
                  {b.date} • {b.slot} {b.sport ? `• ${b.sport}` : ""}
                </div>
              </div>
              <div className="flex items-center gap-8">
                <span className={"badge" + (b.status === "cancelled" ? " badge-amber" : "")}>
                  {b.status === "cancelled" ? "Cancelled" : "Confirmed"}
                </span>
                {b.status !== "cancelled" && (
                  <button className="btn btn-ghost btn-sm" onClick={() => handleCancel(b.id)}>
                    Cancel booking
                  </button>
                )}
              </div>
            </div>
          ))
      )}

      {/* Captain-only sections */}
      {isCaptain && (
        <>
          <div className="section-head" style={{ marginTop: 36 }}>
            <h3 style={{ fontSize: 18 }}>Recruitment Offers Sent</h3>
            <span className="section-count">{recruitedPlayers.length}</span>
          </div>
          {recruitedPlayers.length === 0 ? (
            <div className="empty-state">
              <h3>No offers sent yet</h3>
              <p>Visit the recruitment page to send solo players an offer to join your team.</p>
            </div>
          ) : (
            recruitedPlayers
              .slice()
              .reverse()
              .map((c) => {
                const entity = findPlayer(c.targetId);
                if (!entity) return null;
                return (
                  <div key={c.id} className="match-row">
                    <div>
                      <strong>{entity.name}</strong>
                      <div className="text-sm text-muted mono">
                        {entity.sport} • {entity.position}
                      </div>
                    </div>
                    <div className="flex items-center gap-8">
                      <span className={"badge" + (c.status === "declined" || c.status === "pending" ? " badge-amber" : "")}>
                        {statusLabel(c)}
                      </span>
                      {c.status === "pending" && (
                        <>
                          <button
                            className="btn btn-ghost btn-sm"
                            title="Demo: sample players have no login, so respond on their behalf"
                            onClick={() => simulatePlayerAnswer(c, entity, false)}
                          >
                            Demo: they reject
                          </button>
                          <button
                            className="btn btn-primary btn-sm"
                            title="Demo: sample players have no login, so respond on their behalf"
                            onClick={() => simulatePlayerAnswer(c, entity, true)}
                          >
                            Demo: they accept
                          </button>
                        </>
                      )}
                      {c.status === "accepted" && (
                        <button className="btn btn-ghost btn-sm" onClick={() => openRate(c, entity, "player")}>
                          Rate after match
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
          )}

          <div className="section-head" style={{ marginTop: 36 }}>
            <h3 style={{ fontSize: 18 }}>Team Match Requests Sent</h3>
            <span className="section-count">{teamChallenges.length}</span>
          </div>
          {teamChallenges.length === 0 ? (
            <div className="empty-state">
              <h3>No match requests yet</h3>
              <p>Challenge another team from the Team Matchmaking tab.</p>
            </div>
          ) : (
            teamChallenges
              .slice()
              .reverse()
              .map((c) => {
                const entity = findTeam(c.targetId);
                if (!entity) return null;
                return (
                  <div key={c.id} className="match-row">
                    <div>
                      <strong>{entity.name}</strong>
                      <div className="text-sm text-muted mono">
                        {entity.sport} • {entity.area}
                      </div>
                    </div>
                    <div className="flex items-center gap-8">
                      <span className={"badge" + (c.status === "rated" ? " badge-amber" : "")}>{statusLabel(c)}</span>
                      {c.status !== "rated" && (
                        <button className="btn btn-ghost btn-sm" onClick={() => openRate(c, entity, "team")}>
                          Rate after match
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
          )}

          <div className="section-head" style={{ marginTop: 36 }}>
            <h3 style={{ fontSize: 18 }}>Join Requests to Your Team</h3>
            <span className="section-count">{incomingJoinRequests.length}</span>
          </div>
          {!user.profileId ? (
            <div className="empty-state">
              <h3>No team profile yet</h3>
              <p>Enroll your team so players can find and request to join it.</p>
            </div>
          ) : incomingJoinRequests.length === 0 ? (
            <div className="empty-state">
              <h3>No join requests yet</h3>
              <p>When a player requests to join your team, it'll show up here.</p>
            </div>
          ) : (
            incomingJoinRequests
              .slice()
              .reverse()
              .map((c) => (
                <div key={c.id} className="match-row">
                  <div>
                    <strong>{c.requesterName || "A player"}</strong>
                    <div className="text-sm text-muted mono">wants to join your team</div>
                  </div>
                  <div className="flex items-center gap-8">
                    <span
                      className={
                        "badge" + (c.status === "declined" ? " badge-amber" : c.status === "accepted" ? "" : " badge-amber")
                      }
                    >
                      {statusLabel(c)}
                    </span>
                    {c.status === "pending" && (
                      <>
                        <button className="btn btn-ghost btn-sm" onClick={() => updateConnectionStatus(c.id, "declined")}>
                          Decline
                        </button>
                        <button className="btn btn-primary btn-sm" onClick={() => handleAcceptJoin(c)}>
                          Accept
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))
          )}
        </>
      )}

      {/* Player-only section */}
      {isPlayer && (
        <>
          <div className="section-head" style={{ marginTop: 36 }}>
            <h3 style={{ fontSize: 18 }}>Recruitment Offers</h3>
            <span className="section-count">{incomingOffers.length}</span>
          </div>
          {incomingOffers.length === 0 ? (
            <div className="empty-state">
              <h3>No offers yet</h3>
              <p>When a team captain wants to recruit you, their offer will show up here.</p>
            </div>
          ) : (
            incomingOffers
              .slice()
              .reverse()
              .map((c) => (
                <div key={c.id} className="match-row">
                  <div>
                    <strong>{c.teamName || "A team"}</strong>
                    <div className="text-sm text-muted mono">wants to recruit you</div>
                  </div>
                  <div className="flex items-center gap-8">
                    <span className={"badge" + (c.status !== "accepted" ? " badge-amber" : "")}>{statusLabel(c)}</span>
                    {c.status === "pending" && (
                      <>
                        <button className="btn btn-ghost btn-sm" onClick={() => updateConnectionStatus(c.id, "declined")}>
                          Reject
                        </button>
                        <button className="btn btn-primary btn-sm" onClick={() => handleAcceptOffer(c)}>
                          Accept
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))
          )}

          <div className="section-head" style={{ marginTop: 36 }}>
            <h3 style={{ fontSize: 18 }}>Teams You've Requested to Join</h3>
            <span className="section-count">{myJoinRequests.length}</span>
          </div>
          {myJoinRequests.length === 0 ? (
            <div className="empty-state">
              <h3>No join requests yet</h3>
              <p>Visit the Find a Team page to request to join a team.</p>
            </div>
          ) : (
            myJoinRequests
              .slice()
              .reverse()
              .map((c) => {
                const entity = findTeam(c.targetId);
                if (!entity) return null;
                return (
                  <div key={c.id} className="match-row">
                    <div>
                      <strong>{entity.name}</strong>
                      <div className="text-sm text-muted mono">
                        {entity.sport} • {entity.area}
                      </div>
                      {c.status === "accepted" && entity.contactPhone && (
                        <div className="text-sm mt-8">
                          <span className="text-muted">Call the captain to confirm: </span>
                          <a href={`tel:${entity.contactPhone}`} style={{ color: "var(--turf-green)", fontWeight: 700 }}>
                            {entity.contactPhone}
                          </a>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-8">
                      <span className={"badge" + (c.status !== "accepted" ? " badge-amber" : "")}>{statusLabel(c)}</span>
                      {c.status === "pending" && (
                        <button
                          className="btn btn-primary btn-sm"
                          title="Demo: sample teams have no login, so respond on their captain's behalf"
                          onClick={() => updateConnectionStatus(c.id, "accepted")}
                        >
                          Demo: captain accepts
                        </button>
                      )}
                      {c.status === "accepted" && (
                        <button className="btn btn-ghost btn-sm" onClick={() => openRate(c, entity, "team")}>
                          Rate after match
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
          )}
        </>
      )}

      {rateFor && (
        <RateEntityModal
          entity={rateFor.entity}
          type={rateFor.type}
          onClose={() => setRateFor(null)}
          onSubmit={submitRating}
        />
      )}
    </div>
  );
}

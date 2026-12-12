import { useCallback, useEffect, useRef, useState } from "react";
import { FlightCanvas } from "./components/FlightCanvas";
import { FlightSimulator } from "./sim/FlightSimulator";
import { AIRPORTS, DEFAULT_AIRPORT_ID } from "./shared/airports";
import type {
  AircraftConfig,
  AircraftId,
  LiveryId,
  StartMode,
  Telemetry
} from "./shared/types";

const aircraftOptions: Record<AircraftId, AircraftConfig> = {
  a320: {
    id: "a320",
    name: "Airbus A320neo",
    model: "Single-aisle twin-engine airliner",
    cruiseSpeedKt: 447,
    maxTakeoffMassKg: 78000
  },
  b777: {
    id: "b777",
    name: "Boeing 777",
    model: "Long-haul wide-body twinjet",
    cruiseSpeedKt: 490,
    maxTakeoffMassKg: 351500
  }
};

const emptyTelemetry: Telemetry = {
  speedKt: 0,
  altitudeFt: 0,
  verticalSpeedFpm: 0,
  heading: 0,
  throttle: 0,
  flapSetting: 0,
  onGround: true,
  phase: "PARKED",
  gateAvailable: false,
  bridgeDeployed: false,
  cameraMode: "chase",
  gearDown: true
};

type ApiStatus = "checking" | "online" | "offline";

export default function App() {
  const [selectedAirportId, setSelectedAirportId] = useState(DEFAULT_AIRPORT_ID);
  const airport = AIRPORTS.find((item) => item.id === selectedAirportId) ?? AIRPORTS[0];
  const [selectedAircraftId, setSelectedAircraftId] = useState<AircraftId>("a320");
  const [selectedLiveryId, setSelectedLiveryId] = useState<LiveryId>("default");
  const [callsign, setCallsign] = useState("AIRTRANSIT 01");
  const [preferredStart, setPreferredStart] = useState<StartMode>("gate");
  const [apiStatus, setApiStatus] = useState<ApiStatus>("checking");
  const [flightsLogged, setFlightsLogged] = useState(0);
  const [started, setStarted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [cameraSensitivity, setCameraSensitivity] = useState(1);
  const [shadowsEnabled, setShadowsEnabled] = useState(true);
  const [telemetry, setTelemetry] = useState(emptyTelemetry);
  const [braking, setBraking] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const simulatorRef = useRef<FlightSimulator | null>(null);
  const settingsRef = useRef({ cameraSensitivity, shadowsEnabled });
  settingsRef.current = { cameraSensitivity, shadowsEnabled };
  const selectedAircraft = aircraftOptions[selectedAircraftId];

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/config").then((response) => {
        if (!response.ok) throw new Error("Configuration endpoint unavailable");
        return response.json();
      }),
      fetch("/api/session").then((response) => {
        if (!response.ok) throw new Error("Session endpoint unavailable");
        return response.json();
      })
    ]).then(([config, session]) => {
      if (!active) return;
      if (session.airportId && AIRPORTS.some((item) => item.id === session.airportId)) {
        setSelectedAirportId(session.airportId);
      }
      if (session.callsign) setCallsign(session.callsign);
      if (session.preferredStart === "runway" || session.preferredStart === "gate") {
        setPreferredStart(session.preferredStart);
      }
      setFlightsLogged(Number(session.flightsLogged) || 0);
      setApiStatus("online");
    }).catch(() => {
      if (active) setApiStatus("offline");
    });
    return () => { active = false; };
  }, []);

  const handleTelemetry = useCallback((next: Telemetry) => {
    setTelemetry(next);
  }, []);

  const handleSimulatorReady = useCallback((simulator: FlightSimulator | null) => {
    simulatorRef.current = simulator;
    if (simulator) {
      simulator.setCameraSensitivity(settingsRef.current.cameraSensitivity);
      simulator.setShadowsEnabled(settingsRef.current.shadowsEnabled);
    }
  }, []);

  const handleFlightEvent = useCallback((event: "takeoff" | "landing", current: Telemetry) => {
    fetch("/api/flights", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        event,
        airportId: selectedAirportId,
        aircraft: selectedAircraftId,
        speedKt: current.speedKt,
        altitudeFt: current.altitudeFt
      })
    }).then((response) => {
      if (!response.ok) throw new Error("Flight log could not be saved");
      if (event === "landing") setFlightsLogged((count) => count + 1);
    }).catch(() => setApiStatus("offline"));
  }, [selectedAircraftId, selectedAirportId]);

  const startFlight = async () => {
    setErrorMessage("");
    setPaused(false);
    try {
      const response = await fetch("/api/session", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ callsign, preferredStart, airportId: selectedAirportId })
      });
      if (!response.ok) throw new Error("Session could not be saved");
      setApiStatus("online");
      await fetch("/api/flights", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ event: "session-start", aircraft: selectedAircraftId, speedKt: 0, altitudeFt: 0 })
      });
    } catch {
      setApiStatus("offline");
    }
    setStarted(true);
  };

  const requestBridge = () => {
    const accepted = simulatorRef.current?.requestGate() ?? false;
    if (accepted && simulatorRef.current) {
      setTelemetry(simulatorRef.current.snapshot());
    }
  };

  const changeThrottle = (value: number) => {
    simulatorRef.current?.setThrottle(value);
    setTelemetry((current) => ({ ...current, throttle: value }));
  };

  const toggleBrake = () => {
    const next = !braking;
    setBraking(next);
    simulatorRef.current?.setBraking(next);
  };

  const toggleCamera = () => {
    simulatorRef.current?.toggleCamera();
    if (simulatorRef.current) setTelemetry(simulatorRef.current.snapshot());
  };

  const handlePauseChange = useCallback((next: boolean) => {
    setPaused(next);
    if (!next) setShowSettings(false);
  }, []);

  const togglePause = () => {
    simulatorRef.current?.togglePause();
  };

  const returnToAircraftSelection = () => {
    simulatorRef.current?.setPaused(false);
    setStarted(false);
    setPaused(false);
    setShowSettings(false);
    setBraking(false);
    setTelemetry(emptyTelemetry);
    setErrorMessage("");
  };

  const updateCameraSensitivity = (value: number) => {
    setCameraSensitivity(value);
    simulatorRef.current?.setCameraSensitivity(value);
  };

  const updateShadowsEnabled = (enabled: boolean) => {
    setShadowsEnabled(enabled);
    simulatorRef.current?.setShadowsEnabled(enabled);
  };

  const toggleFullscreen = () => {
    const target = document.querySelector(".sim-stage");
    if (!document.fullscreenElement && target instanceof HTMLElement) {
      void target.requestFullscreen?.();
    } else {
      void document.exitFullscreen?.();
    }
  };

  if (!started) {
    return (
      <main className="launch-screen">
        <div className="launch-background">
          <div className="launch-sun" />
          <div className="launch-horizon" />
          <div className="launch-runway" />
          <div className="launch-aircraft-mark">A</div>
        </div>
        <header className="launch-header">
          <div className="brand-lockup">
            <div className="brand-mark">A</div>
            <div>
              <div className="brand-name">AIRTRANSIT</div>
              <div className="brand-subtitle">FLIGHT SIMULATOR</div>
            </div>
          </div>
          <div className="version-label"><span className="status-dot" /> EARLY ACCESS · 0.2.0</div>
        </header>

        <section className="launch-content">
          <div className="eyebrow"><span className="eyebrow-line" /> THE WORLD, FROM THE FLIGHT DECK</div>
          <h1>Explore Aurelia.<br /><span>Own the skies.</span></h1>
          <p className="launch-copy">
            Choose a fictional airport anywhere across a vast world, select your aircraft, and take to the skies.
          </p>

          <div className="start-block airport-select-block">
            <div className="section-label">SELECT AIRPORT · AURELIA</div>
            <div className="start-options airport-options">
              {AIRPORTS.map((option) => {
                const selected = option.id === selectedAirportId;
                return (
                  <button
                    key={option.id}
                    className={selected ? "start-option selected" : "start-option"}
                    aria-pressed={selected}
                    onClick={() => setSelectedAirportId(option.id)}
                  >
                    <span className="option-icon airport-option-icon">{option.icao}</span>
                    <span className="option-copy">
                      <strong>{option.name}</strong>
                      <small>{option.airportClass} · {option.runwayCount} runways · {option.gateCount} gates</small>
                    </span>
                    <span className="option-check">{selected ? "✓" : ""}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="airport-card">
            <div className="airport-card-top">
              <div className="airport-icon"><span className="material-glyph">✈</span></div>
              <div className="airport-meta">
                <span className="card-kicker">SELECTED AIRPORT</span>
                <strong>{airport.name}</strong>
                <span>{airport.city}, {airport.country}</span>
              </div>
              <div className="airport-code">{airport.icao}</div>
            </div>
            <div className="airport-details">
              <div><span>RUNWAY</span><strong>{airport.runway}</strong></div>
              <div><span>LENGTH</span><strong>{airport.runwayLengthM.toLocaleString()} M</strong></div>
              <div><span>RUNWAYS</span><strong>{airport.runwayCount}</strong></div>
              <div><span>GATES</span><strong>{airport.gateCount}</strong></div>
              <div><span>AIRPORT TYPE</span><strong>{airport.airportClass.toUpperCase()}</strong></div>
              <div><span>REGION</span><strong>{airport.region.toUpperCase()}</strong></div>
            </div>
          </div>

          <div className="start-block aircraft-select-block">
            <div className="section-label">SELECT AIRCRAFT</div>
            <div className="start-options">
              {(Object.keys(aircraftOptions) as AircraftId[]).map((id) => {
                const option = aircraftOptions[id];
                const selected = id === selectedAircraftId;
                return (
                  <button
                    key={id}
                    className={selected ? "start-option selected" : "start-option"}
                    aria-pressed={selected}
                    onClick={() => setSelectedAircraftId(id)}
                  >
                    <span className={id === "a320"
                      ? "option-icon aircraft-option-icon"
                      : "option-icon aircraft-option-icon b777"}
                    >
                      {id === "a320" ? "A" : "777"}
                    </span>
                    <span className="option-copy">
                      <strong>{option.name}</strong>
                      <small>{option.model} · {option.cruiseSpeedKt} kt</small>
                    </span>
                    <span className="option-check">{selected ? "✓" : ""}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {selectedAircraftId === "b777" && (
            <div className="start-block livery-select-block">
              <div className="section-label">SELECT LIVERY</div>
              <div className="start-options">
                <button
                  className={selectedLiveryId === "default" ? "start-option selected" : "start-option"}
                  aria-pressed={selectedLiveryId === "default"}
                  onClick={() => setSelectedLiveryId("default")}
                >
                  <span className="option-icon livery-icon">777</span>
                  <span className="option-copy"><strong>Original</strong><small>Factory livery</small></span>
                  <span className="option-check">{selectedLiveryId === "default" ? "✓" : ""}</span>
                </button>
                <button
                  className={selectedLiveryId === "lufthansa" ? "start-option selected" : "start-option"}
                  aria-pressed={selectedLiveryId === "lufthansa"}
                  onClick={() => setSelectedLiveryId("lufthansa")}
                >
                  <span className="option-icon livery-icon lufthansa">LH</span>
                  <span className="option-copy"><strong>Lufthansa</strong><small>Blue and yellow livery</small></span>
                  <span className="option-check">{selectedLiveryId === "lufthansa" ? "✓" : ""}</span>
                </button>
              </div>
            </div>
          )}

          <div className="start-block">
            <div className="section-label">START POSITION</div>
            <div className="start-options">
              <button className={preferredStart === "gate" ? "start-option selected" : "start-option"} onClick={() => setPreferredStart("gate")}>
                <span className="option-icon">▤</span>
                <span className="option-copy"><strong>Gate stand</strong><small>Cold start · terminal apron</small></span>
                <span className="option-check">{preferredStart === "gate" ? "✓" : ""}</span>
              </button>
              <button className={preferredStart === "runway" ? "start-option selected" : "start-option"} onClick={() => setPreferredStart("runway")}>
                <span className="option-icon">⌁</span>
                <span className="option-copy"><strong>Runway</strong><small>Ready for takeoff · runway {airport.runway.split(" · ")[0]}</small></span>
                <span className="option-check">{preferredStart === "runway" ? "✓" : ""}</span>
              </button>
            </div>
          </div>

          <label className="callsign-field">
            <span className="section-label">PILOT CALLSIGN</span>
            <input maxLength={20} value={callsign} onChange={(event) => setCallsign(event.target.value)} placeholder="AIRTRANSIT 01" />
          </label>

          <button className="launch-button" onClick={() => void startFlight()}>
            <span>ENTER FLIGHT</span><span className="launch-arrow">↗</span>
          </button>
          <div className="launch-footnote">
            <span className={apiStatus === "online" ? "status-dot" : "status-dot muted"} />
            {apiStatus === "checking" ? "CONNECTING TO FLIGHT SERVICES" : apiStatus === "online" ? "FLIGHT SERVICES ONLINE" : "LOCAL FLIGHT MODE · SESSION API OFFLINE"}
          </div>
        </section>

        <footer className="launch-footer">
          <span>ONE AIRPORT. ONE AIRCRAFT. A WORLD OF DETAIL.</span>
          <span>BUILT FOR AIRTRANSIT</span>
        </footer>
      </main>
    );
  }

  return (
    <main className="sim-stage">
      <FlightCanvas
        startMode={preferredStart}
        aircraftId={selectedAircraftId}
        airportId={selectedAirportId}
        liveryId={selectedLiveryId}
        onTelemetry={handleTelemetry}
        onFlightEvent={handleFlightEvent}
        onReady={handleSimulatorReady}
        onPauseChange={handlePauseChange}
        onError={setErrorMessage}
      />
      <div className="scene-vignette" />

      <header className="sim-topbar">
        <div className="sim-brand">
          <div className="brand-mark small">A</div>
          <div><strong>AIRTRANSIT</strong><span>FLIGHT SIMULATOR</span></div>
        </div>
        <div className="sim-location">
          <span className="location-tag">{airport.icao}</span>
          <span>{airport.name}</span>
          <i />
          <span>{airport.city}, {airport.country}</span>
        </div>
        <div className="topbar-actions">
          <span className="api-indicator"><i className={apiStatus === "online" ? "status-dot" : "status-dot muted"} /> {apiStatus === "online" ? "SYNCED" : "LOCAL"}</span>
          <button className="icon-button" title="Toggle cinematic camera (C)" onClick={toggleCamera}>◉</button>
          <button className="icon-button" title="Pause (Escape)" aria-label="Pause simulation" onClick={togglePause}>Ⅱ</button>
          <button className="icon-button" title="Fullscreen" onClick={toggleFullscreen}>⛶</button>
        </div>
      </header>

      <div className="flight-info-card">
        <div className="flight-info-heading"><span>FLIGHT STATUS</span><b className={telemetry.onGround ? "phase-ground" : "phase-air"}>{telemetry.phase}</b></div>
        <div className="telemetry-grid">
          <div className="telemetry-cell"><span>IAS</span><strong>{Math.round(telemetry.speedKt).toString().padStart(3, "0")}</strong><small>KT</small></div>
          <div className="telemetry-cell"><span>ALT</span><strong>{Math.round(telemetry.altitudeFt).toLocaleString()}</strong><small>FT</small></div>
          <div className="telemetry-cell"><span>HDG</span><strong>{Math.round(telemetry.heading).toString().padStart(3, "0")}</strong><small>°</small></div>
          <div className="telemetry-cell"><span>V/S</span><strong className={telemetry.verticalSpeedFpm >= 0 ? "positive" : "negative"}>{Math.round(telemetry.verticalSpeedFpm).toLocaleString()}</strong><small>FPM</small></div>
        </div>
        <div className="callsign-readout"><span>FLIGHT</span><strong>{callsign.trim() || "AIRTRANSIT 01"}</strong><span className="aircraft-type">{selectedAircraft.name.toUpperCase()}</span></div>
      </div>

      <div className="left-lower-stack">
        <div className="control-card">
          <div className="panel-title">FLIGHT CONTROLS <span>KEYBOARD</span></div>
          <div className="key-row"><kbd>W</kbd><span>Pitch down</span></div>
          <div className="key-row"><kbd>S</kbd><span>Pitch up</span></div>
          <div className="key-row"><kbd>A</kbd><kbd>D</kbd><span>Bank left / right</span></div>
          <div className="key-row"><kbd>Q</kbd><kbd>E</kbd><span>Rudder / turn</span></div>
          <div className="key-row"><kbd>SHIFT</kbd><kbd>CTRL</kbd><span>Throttle up / down</span></div>
          <div className="key-row"><kbd>F</kbd><span>Flaps {Math.round(telemetry.flapSetting * 3)} · cycle setting</span></div>
          <div className="key-row"><kbd>SPACE</kbd><span>Wheel brakes</span></div>
          <div className="key-row"><kbd>B</kbd><span>Reverse thrust on ground</span></div>
          <div className="key-row"><kbd>G</kbd><span>Landing gear up / down</span></div>
          <div className="key-row"><kbd>DRAG</kbd><span>Orbit camera</span></div>
          <div className="key-row"><kbd>SCROLL</kbd><span>Zoom camera</span></div>
          <div className="key-row"><kbd>C</kbd><span>Toggle camera view</span></div>
        </div>
        <div className="flight-count"><span className="flight-count-icon">↗</span><div><small>COMPLETED FLIGHTS</small><strong>{flightsLogged.toString().padStart(2, "0")}</strong></div></div>
      </div>

      <div className="bottom-controls">
        <div className="throttle-control">
          <div className="throttle-heading"><span>THROTTLE</span><strong>{Math.round(telemetry.throttle)}<small>%</small></strong></div>
          <input
            type="range"
            min="0"
            max="100"
            step="1"
            value={Math.round(telemetry.throttle)}
            onChange={(event) => changeThrottle(Number(event.target.value))}
            aria-label="Engine throttle"
          />
          <div className="throttle-labels"><span>IDLE</span><span>TAKEOFF POWER</span></div>
        </div>
        <button className={braking ? "brake-button active" : "brake-button"} onClick={toggleBrake}>
          <span className="brake-indicator" /> {braking ? "BRAKES SET" : "PARKING BRAKE"}
        </button>
        <button className="gate-button" disabled={!telemetry.gateAvailable} onClick={requestBridge}>
          <span className="gate-button-icon">⇄</span>
          <span><strong>{telemetry.bridgeDeployed ? "RETRACT JET BRIDGE" : "REQUEST JET BRIDGE"}</strong><small>{telemetry.gateAvailable ? "USER-CONTROLLED GATE EQUIPMENT" : "PARK AT STAND 01 TO ENABLE"}</small></span>
          <span className="gate-button-arrow">→</span>
        </button>
      </div>

      <div className="sim-footer">
        <span><i className="status-dot" /> SIMULATION RUNNING</span>
        <span>{airport.icao} <b>·</b> {selectedAircraft.id.toUpperCase()} <b>·</b> {callsign.toUpperCase()}</span>
      </div>
      {paused && (
        <div className="pause-overlay">
          <section className="pause-menu" role="dialog" aria-modal="true" aria-labelledby="pause-title">
            <div className="pause-kicker">FLIGHT SIMULATOR · {selectedAircraft.id.toUpperCase()}</div>
            <h2 id="pause-title">{showSettings ? "Settings" : "Simulation paused"}</h2>
            {showSettings ? (
              <div className="pause-settings">
                <label className="setting-row">
                  <span><strong>Camera sensitivity</strong><small>Adjust aircraft orbit speed</small></span>
                  <input
                    type="range"
                    min="0.4"
                    max="2"
                    step="0.1"
                    value={cameraSensitivity}
                    onChange={(event) => updateCameraSensitivity(Number(event.target.value))}
                  />
                  <b>{cameraSensitivity.toFixed(1)}×</b>
                </label>
                <label className="setting-row shadow-setting">
                  <span><strong>Aircraft and scenery shadows</strong><small>Disable to improve performance</small></span>
                  <input
                    type="checkbox"
                    checked={shadowsEnabled}
                    onChange={(event) => updateShadowsEnabled(event.target.checked)}
                  />
                </label>
                <button className="pause-action" onClick={() => setShowSettings(false)}>Back</button>
              </div>
            ) : (
              <div className="pause-actions">
                <button className="pause-action primary" onClick={togglePause}>Resume flight <span>↗</span></button>
                <button className="pause-action" onClick={() => setShowSettings(true)}>Settings <span>⚙</span></button>
                <button className="pause-action" onClick={returnToAircraftSelection}>Return to aircraft selection <span>←</span></button>
                <p>Press Escape to resume</p>
              </div>
            )}
          </section>
        </div>
      )}
      {errorMessage && <div className="error-toast">{errorMessage}</div>}
    </main>
  );
}

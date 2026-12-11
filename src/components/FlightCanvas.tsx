import { useEffect, useRef } from "react";
import { FlightSimulator } from "../sim/FlightSimulator";
import type { AircraftId, LiveryId, StartMode, Telemetry } from "../shared/types";

interface FlightCanvasProps {
  startMode: StartMode;
  aircraftId: AircraftId;
  liveryId: LiveryId;
  onTelemetry: (telemetry: Telemetry) => void;
  onFlightEvent: (event: "takeoff" | "landing", telemetry: Telemetry) => void;
  onReady: (simulator: FlightSimulator | null) => void;
  onPauseChange: (paused: boolean) => void;
  onError: (message: string) => void;
}

export function FlightCanvas({
  startMode,
  aircraftId,
  liveryId,
  onTelemetry,
  onFlightEvent,
  onReady,
  onPauseChange,
  onError
}: FlightCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let simulator: FlightSimulator | null = null;
    try {
      simulator = new FlightSimulator(
        canvas, startMode, aircraftId, liveryId, onTelemetry, onFlightEvent, onPauseChange
      );
      onReady(simulator);
    } catch (error) {
      console.error("Unable to initialise the Airtransit renderer", error);
      onReady(null);
      onError("The 3D scene could not start. Try reloading the page or using a browser with WebGL enabled.");
    }
    return () => {
      onReady(null);
      simulator?.dispose();
    };
  }, [startMode, aircraftId, liveryId, onTelemetry, onFlightEvent, onReady, onPauseChange, onError]);

  return (
    <>
      <canvas ref={canvasRef} className="flight-canvas" aria-label="Airtransit flight simulator 3D scene" />
      <div className="imagery-attribution">Satellite imagery © Esri, Maxar, Earthstar Geographics, and the GIS User Community</div>
    </>
  );
}

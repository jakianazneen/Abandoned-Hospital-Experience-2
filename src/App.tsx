import { useEffect } from "react";
import HorrorAudioProvider from "./components/HorrorAudioController";
import SceneManager from "./components/SceneManager";
import FilmOverlay from "./components/FilmOverlay";
import Hud from "./components/Hud";
import Gate from "./components/Gate";
import EndCard from "./components/EndCard";
import RecordModal from "./components/RecordModal";
import { useAssets } from "./hooks/useAssets";
import { useExperience } from "./state/experience";

function Experience() {
  useAssets();
  const phase = useExperience((state) => state.phase);
  const reduceMotion = useExperience((state) => state.reduceMotion);

  useEffect(() => {
    document.documentElement.classList.toggle("is-calm", reduceMotion);
  }, [reduceMotion]);

  return (
    <>
      <SceneManager />
      <FilmOverlay />
      <Hud />
      {phase === "ended" ? <EndCard /> : <Gate />}
      <RecordModal />
    </>
  );
}

export default function App() {
  return (
    <HorrorAudioProvider>
      <Experience />
    </HorrorAudioProvider>
  );
}

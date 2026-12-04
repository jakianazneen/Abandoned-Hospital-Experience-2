import entranceImg from "../assets/images/hospital-exterior.jpg";
import patientWardImg from "../assets/images/patient-ward.jpg";
import ecgRoomImg from "../assets/images/ecg-room.jpg";
import nurseCorridorImg from "../assets/images/nurse-corridor.jpg";
import isolationRoomImg from "../assets/images/isolation-room.jpg";
import operatingTheatreImg from "../assets/images/operating-theatre.jpg";
import wheelchairImg from "../assets/images/wheelchair.jpg";
import nurseImg from "../assets/images/nurse-silhouette.jpg";
import figureImg from "../assets/images/final-figure.jpg";
import paperImg from "../assets/images/paper.jpg";
import type { HospitalScene, SceneId } from "../types/hospital";

export { wheelchairImg, nurseImg, figureImg, paperImg };

export const SCENES: HospitalScene[] = [
  {
    id: "entrance",
    index: 0,
    title: "The Entrance",
    location: "Ward 13 · Established 1897 · Closed forever",
    background: entranceImg,
    ambientSound: "wind",
    description:
      "The front doors of an abandoned hospital at night. A rusted sign reads Ward 13. A single lamp flickers above the door.",
  },
  {
    id: "patient-ward",
    index: 1,
    title: "Empty Patient Ward",
    location: "East Wing · Ground Floor",
    background: patientWardImg,
    ambientSound: "ambience",
    description:
      "A long ward of iron beds and torn privacy curtains. A medicine cabinet, an IV stand, an empty wheelchair in the aisle.",
  },
  {
    id: "ecg-room",
    index: 2,
    title: "The ECG Room",
    location: "East Wing · Monitoring",
    background: ecgRoomImg,
    ambientSound: "ambience",
    description:
      "A cardiac monitor on a wheeled cart, cables trailing to the floor. An oxygen cylinder, a bedside table, an empty bed.",
  },
  {
    id: "nurse-corridor",
    index: 3,
    title: "The Nurse Corridor",
    location: "East Wing · North Corridor",
    background: nurseCorridorImg,
    ambientSound: "ambience",
    description:
      "A narrow corridor lined with examination room doors. A nurse station on the left. The far end is lost in darkness.",
  },
  {
    id: "isolation-room",
    index: 4,
    title: "The Isolation Room",
    location: "Ward 13 · Room 13",
    background: isolationRoomImg,
    ambientSound: "ambience",
    description:
      "A locked steel door with a small observation window. Tally marks scratched into the walls. Papers scattered across the floor.",
  },
  {
    id: "operating-theatre",
    index: 5,
    title: "The Operating Theatre",
    location: "Ward 13 · Theatre 1",
    background: operatingTheatreImg,
    ambientSound: "drone",
    description:
      "An operating table under a dead surgical lamp. A tray of rusted instruments. Stained curtains. One dark corner.",
  },
];

export const sceneById = (id: SceneId): HospitalScene =>
  SCENES.find((scene) => scene.id === id) ?? SCENES[0];

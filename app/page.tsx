import type { Metadata } from "next";
import { WheelStudio } from "./WheelStudio";

export const metadata: Metadata = {
  description:
    "A polished, private-by-design spinning wheel for games, classrooms, parties, and quick decisions.",
};

export default function Home() {
  return <WheelStudio />;
}

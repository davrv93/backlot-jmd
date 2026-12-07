import React from "react";
import { Composition, registerRoot } from "remotion";
import { Colibri } from "./Colibri";

const Root: React.FC = () => (
  <Composition
    id="Colibri"
    component={Colibri}
    durationInFrames={900}
    fps={30}
    width={1920}
    height={1080}
  />
);
registerRoot(Root);

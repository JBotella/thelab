import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { GameRuntime } from '@/game/runtime/GameRuntime';
import { readRigs } from '@/state/rigs';
import { BridgeView } from './BridgeView';
import { CentrifugeView } from './CentrifugeView';
import { CyclotronView } from './CyclotronView';
import { MaglevView } from './MaglevView';
import { ReactorView } from './ReactorView';
import { LasersView } from './LasersView';
import { GasGunView } from './GasGunView';
import { ShockView } from './ShockView';
import { TellurionView } from './TellurionView';
import { WellView } from './WellView';
import { FlumeView } from './FlumeView';
import { WreckerView } from './WreckerView';

const INTERVAL = 0.1;

/** Las máquinas grandes, y su panel al acercarse. */
export function RigsView({ runtime }: { runtime: GameRuntime }) {
  const wait = useRef(0);
  useFrame((_, delta) => {
    wait.current += delta;
    if (wait.current < INTERVAL) return;
    wait.current = 0;
    readRigs(runtime);
  });
  return (
    <>
      <WreckerView runtime={runtime} />
      <BridgeView runtime={runtime} />
      <FlumeView runtime={runtime} />
      <CentrifugeView runtime={runtime} />
      <CyclotronView runtime={runtime} />
      <WellView runtime={runtime} />
      <TellurionView runtime={runtime} />
      <ShockView runtime={runtime} />
      <GasGunView runtime={runtime} />
      <LasersView runtime={runtime} />
      <ReactorView runtime={runtime} />
      <MaglevView runtime={runtime} />
    </>
  );
}

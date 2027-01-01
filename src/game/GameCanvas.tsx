import { PerformanceMonitor } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { useEffect, useState } from 'react';
import { MaterialLibrary } from '@/engine/rendering/MaterialLibrary';
import { useSessionStore } from '@/state/sessionStore';
import { createWorkshop } from './level/workshop';
import { useGameRuntime } from './view/useGameRuntime';
import { BeamView } from './view/BeamView';
import { BuildCamera } from './view/BuildCamera';
import { BuildTools } from './view/BuildTools';
import { AstroView } from './view/AstroView';
import { ApparatusView } from './view/ApparatusView';
import { GasView } from './view/GasView';
import { WaveView } from './view/WaveView';
import { SeparationView } from './view/SeparationView';
import { GroundView } from './view/GroundView';
import { BiologyView } from './view/BiologyView';
import { QuantumView } from './view/QuantumView';
import { BallisticsView } from './view/BallisticsView';
import { MagnetView } from './view/MagnetView';
import { NotebookProbe } from './view/NotebookProbe';
import { AimProbe } from './view/AimProbe';
import { ConnectionsView } from './view/ConnectionsView';
import { DomeView } from './view/DomeView';
import { TelescopeView } from './view/TelescopeView';
import { GlobeView } from './view/GlobeView';
import { ElectricView } from './view/ElectricView';
import { EntitiesView } from './view/EntitiesView';
import { FailureView } from './view/FailureView';
import { CaptureProbe } from './view/CaptureProbe';
import { ChemistryView } from './view/ChemistryView';
import { JarView } from './view/JarView';
import { TongsView } from './view/TongsView';
import { FluidView } from './view/FluidView';
import { ScreenView } from './view/ScreenView';
import { SensorView } from './view/SensorView';
import { JamView } from './view/JamView';
import { LessonProbe } from './view/LessonProbe';
import { LevelView } from './view/LevelView';
import { VegetationView } from './view/VegetationView';
import { EngineView } from './view/EngineView';
import { Lighting } from './view/Lighting';
import { WindView } from './view/WindView';
import { MaterialLibraryContext } from './view/MaterialLibraryContext';
import { EffectsView } from './view/EffectsView';
import { FlameView } from './view/FlameView';
import { ImpactSounds } from './view/ImpactSounds';
import { PeriodicTableView } from './view/PeriodicTableView';
import { PlayerRig } from './view/PlayerRig';
import { ReplayView } from './view/ReplayView';
import { StationProbe } from './view/StationProbe';
import { GraphicsSettings } from './view/GraphicsSettings';
import { MachineSound } from './view/MachineSound';
import { ShadowUpdater } from './view/ShadowUpdater';
import { Sky } from './view/Sky';
import { SimulationProbe } from './view/SimulationProbe';
import { useSettingsStore } from '@/state/settingsStore';
import { DroneView } from './view/DroneView';
import { RingsView } from './view/RingsView';
import { VehicleView } from './view/VehicleView';
import { BalloonView } from './view/BalloonView';
import { BlastView } from './view/BlastView';
import { BurnView } from './view/BurnView';
import { HandExtinguisher } from './view/HandExtinguisher';
import { HandGunView } from './view/HandGunView';
import { HandTorch } from './view/HandTorch';
import { CutsView } from './view/CutsView';
import { CrashView } from './view/CrashView';
import { DummyView } from './view/DummyView';
import { TorchView } from './view/TorchView';
import { MeltView } from './view/MeltView';
import { FurnaceView } from './view/FurnaceView';
import { MeterView } from './view/MeterView';
import { AnemometerView } from './view/AnemometerView';
import { DayClock } from './view/DayClock';
import { ClampView } from './view/ClampView';
import { SwitchboardView } from './view/SwitchboardView';
import { PlantView } from './view/PlantView';
import { CatapultSound } from './view/CatapultSound';
import { CatapultView } from './view/CatapultView';
import { CloudView } from './view/CloudView';
import { CannonsView } from './view/CannonsView';
import { TeslaView } from './view/TeslaView';
import { RigsView } from './view/rigs/RigsView';
import { PressView } from './view/PressView';
import { TowerView } from './view/TowerView';
import { TunnelView } from './view/TunnelView';
import { TurbineView } from './view/TurbineView';
import { FlightView } from './view/FlightView';
import { CourseView } from './view/CourseView';
import { AvatarView } from './view/AvatarView';
import { NavProbe } from './view/NavProbe';
import { SonicView } from './view/SonicView';
import { SledView } from './view/SledView';
import { RocketView } from './view/RocketView';
import { FuelView } from './view/FuelView';
import { OutletLabels } from './view/OutletLabels';
import { RainView } from './view/RainView';
import { WeatherSound } from './view/WeatherSound';
import { StatsProbe } from './view/StatsProbe';
import { WarmRender } from './view/WarmRender';

/** Límites de la resolución automática, en píxeles de render por píxel CSS. */
const MIN_DPR = 0.6;
const MAX_DPR = Math.min(window.devicePixelRatio, 1.75);
/** Resolución fija de cada calidad elegida a mano. */
const FIXED_DPR = { high: MAX_DPR, medium: Math.min(1, MAX_DPR), low: 0.7 } as const;

export default function GameCanvas() {
  const [level] = useState(createWorkshop);
  const [materials] = useState(() => new MaterialLibrary());
  const quality = useSettingsStore((state) => state.quality);
  const sharpness = useSettingsStore((state) => state.sharpness);
  const automatic = MIN_DPR + (MAX_DPR - MIN_DPR) * sharpness;
  const dpr = quality === 'auto' ? automatic : FIXED_DPR[quality];
  const ready = useSessionStore((state) => state.ready);
  const building = useSessionStore((state) => state.mode === 'build');
  const runtime = useGameRuntime(level);

  useEffect(() => () => materials.dispose(), [materials]);
  // Lo está cuando `WarmRender` tiene todo preparado.
  useEffect(() => () => useSessionStore.setState({ ready: false }), [runtime]);

  if (!runtime) return null;
  return (
    <Canvas
      // PCFShadowMap: en las versiones actuales de Three.js ya filtra con bordes suaves.
      shadows="percentage"
      dpr={dpr}
      camera={{
        fov: useSettingsStore.getState().fov,
        near: 0.05,
        far: 260,
        // Desde el primer instante en los ojos del jugador: construir parte de esta vista.
        position: runtime.eye,
        rotation: [level.spawn.pitch, level.spawn.yaw, 0, 'YXZ'],
      }}
      gl={{ powerPreference: 'high-performance' }}
    >
      {/* Baja o sube la resolución según los FPS, para que vaya fluido en cualquier equipo. */}
      {quality === 'auto' && ready && (
        <PerformanceMonitor
          factor={useSettingsStore.getState().sharpness}
          step={0.15}
          iterations={6}
          // Lo que da por hecho del monitor es lo más que ha visto: si va lento desde el principio,
          // creería que es lo normal.
          bounds={(seen) => [48, Math.max(60, seen) * 0.95]}
          onChange={({ factor }) => {
            if (factor !== useSettingsStore.getState().sharpness)
              useSettingsStore.setState({ sharpness: factor });
          }}
        />
      )}
      <GraphicsSettings />
      <MachineSound runtime={runtime} />
      <WeatherSound runtime={runtime} />
      <ShadowUpdater runtime={runtime} />
      <MaterialLibraryContext value={materials}>
        <DayClock runtime={runtime} />
        <Sky runtime={runtime} />
        <Lighting runtime={runtime} />
        <DomeView runtime={runtime} />
        <TelescopeView />
        <GlobeView runtime={runtime} />
        <WindView runtime={runtime} />
        <RainView runtime={runtime} />
        <OutletLabels runtime={runtime} />
        <LevelView level={level} runtime={runtime} />
        <VegetationView level={level} runtime={runtime} />
        <EntitiesView runtime={runtime} />
        <ConnectionsView runtime={runtime} />
        <ElectricView runtime={runtime} />
        <FailureView runtime={runtime} />
        <JamView runtime={runtime} />
        <ScreenView runtime={runtime} />
        <SensorView runtime={runtime} />
        <BeamView runtime={runtime} />
        <FluidView runtime={runtime} />
        <EngineView runtime={runtime} />
        <RocketView runtime={runtime} />
        <SledView runtime={runtime} />
        <FlightView runtime={runtime} />
        <TurbineView runtime={runtime} />
        <PlantView runtime={runtime} />
        <ClampView runtime={runtime} />
        <AnemometerView runtime={runtime} />
        <SwitchboardView runtime={runtime} />
        <FuelView runtime={runtime} />
        <VehicleView runtime={runtime} />
        <DroneView runtime={runtime} />
        <RingsView runtime={runtime} />
        <ChemistryView runtime={runtime} />
        <AstroView runtime={runtime} />
        <BalloonView runtime={runtime} />
        <BurnView runtime={runtime} />
        <TorchView runtime={runtime} />
        <CutsView runtime={runtime} />
        <HandTorch runtime={runtime} />
        <HandGunView runtime={runtime} />
        <HandExtinguisher runtime={runtime} />
        <MeltView runtime={runtime} />
        <FurnaceView runtime={runtime} />
        <BlastView runtime={runtime} />
        <SonicView runtime={runtime} />
        <CourseView runtime={runtime} />
        <AvatarView runtime={runtime} />
        <JarView runtime={runtime} />
        <TongsView runtime={runtime} />
        <MeterView runtime={runtime} />
        <ApparatusView runtime={runtime} />
        <MagnetView runtime={runtime} />
        <GasView runtime={runtime} />
        <BallisticsView runtime={runtime} />
        <DummyView runtime={runtime} />
        <CrashView runtime={runtime} />
        <TunnelView runtime={runtime} />
        <CatapultView runtime={runtime} />
        <TowerView runtime={runtime} />
        <PressView runtime={runtime} />
        <RigsView runtime={runtime} />
        <TeslaView runtime={runtime} />
        <CannonsView runtime={runtime} />
        <CloudView runtime={runtime} />
        <CatapultSound runtime={runtime} />
        <QuantumView runtime={runtime} />
        <BiologyView runtime={runtime} />
        <GroundView runtime={runtime} />
        <SeparationView runtime={runtime} />
        <WaveView runtime={runtime} />
        <PeriodicTableView board={level.periodicTable} />
        <ImpactSounds runtime={runtime} />
        <StationProbe level={level} runtime={runtime} />
        <FlameView />
        <EffectsView />
      </MaterialLibraryContext>
      <PlayerRig runtime={runtime} spawn={level.spawn} />
      <ReplayView runtime={runtime} />
      {building && (
        <>
          <BuildCamera level={level} runtime={runtime} />
          <BuildTools level={level} runtime={runtime} />
        </>
      )}
      <AimProbe runtime={runtime} />
      <SimulationProbe runtime={runtime} />
      <LessonProbe runtime={runtime} />
      <NotebookProbe runtime={runtime} />
      <CaptureProbe />
      <NavProbe runtime={runtime} />
      <StatsProbe runtime={runtime} />
      <WarmRender />
    </Canvas>
  );
}

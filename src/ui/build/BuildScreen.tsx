import { JamPanel } from '@/ui/JamPanel';
import { LessonPanel } from '@/ui/lessons/LessonPanel';
import { useSimulationStore } from '@/state/simulationStore';
import { ContextMenu } from './ContextMenu';
import { DragBadge } from './DragBadge';
import { Inspector } from './Inspector';
import { Hotbar } from './Hotbar';
import { LabName } from './LabName';
import { Library } from './Library';
import { SelectionBox } from './SelectionBox';
import { SketchPad } from './SketchPad';
import { Toolbar } from './Toolbar';
import { useBuildShortcuts } from './useBuildShortcuts';

export function BuildScreen() {
  const stopped = useSimulationStore((state) => state.phase === 'stopped');
  useBuildShortcuts();
  return (
    <>
      <LabName />
      <Toolbar />
      <div className="side">
        <LessonPanel />
        <JamPanel />
        <Inspector />
      </div>
      <SelectionBox />
      <ContextMenu />
      {stopped && (
        <>
          <Library />
          <Hotbar />
          <DragBadge />
          <SketchPad />
        </>
      )}
    </>
  );
}

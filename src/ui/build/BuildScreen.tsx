import { DragBadge } from './DragBadge';
import { Inspector } from './Inspector';
import { Hotbar } from './Hotbar';
import { LabName } from './LabName';
import { Library } from './Library';
import { Toolbar } from './Toolbar';
import { useBuildShortcuts } from './useBuildShortcuts';

export function BuildScreen() {
  useBuildShortcuts();
  return (
    <>
      <LabName />
      <Toolbar />
      <Inspector />
      <Library />
      <Hotbar />
      <DragBadge />
    </>
  );
}

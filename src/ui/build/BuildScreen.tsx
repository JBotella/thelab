import { Inspector } from './Inspector';
import { PartBar } from './PartBar';
import { Toolbar } from './Toolbar';
import { useBuildShortcuts } from './useBuildShortcuts';

export function BuildScreen() {
  useBuildShortcuts();
  return (
    <>
      <Toolbar />
      <Inspector />
      <PartBar />
    </>
  );
}

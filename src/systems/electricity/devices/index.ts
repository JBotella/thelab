import type { ElectricalModel } from '@/entities/types';
import { Controller, SensorContact } from './automation';
import type { Nodes } from '@/systems/network/Network';
import type { Device } from './Device';
import { Capacitor, Diode, Potentiometer, Relay, Transistor } from './electronic';
import { Battery, Fuse, MotorDevice, Resistor, Supply, Switch, Transformer } from './power';

export { Fatigue } from './Device';
export type { Device, ElectricalReading, MotorCommand } from './Device';
export { Controller, MotorDevice, SensorContact };

/** `null` si la pieza no puede funcionar con sus parámetros. */
export function createDevice(model: ElectricalModel, ports: readonly Nodes[]): Device | null {
  switch (model.kind) {
    case 'resistor':
      return new Resistor(model, ports);
    case 'switch':
      return new Switch(ports);
    case 'fuse':
      return new Fuse(model, ports);
    case 'battery':
      return new Battery(model, ports);
    case 'supply':
      return new Supply(model, ports);
    case 'transformer':
      return new Transformer(model, ports);
    case 'diode':
      return new Diode(model, ports);
    case 'capacitor':
      return new Capacitor(model, ports);
    case 'transistor':
      return new Transistor(model, ports);
    case 'relay':
      return new Relay(model, ports);
    case 'potentiometer':
      return new Potentiometer(model, ports);
    case 'sensor':
      return new SensorContact(ports);
    case 'controller':
      return new Controller(ports);
    case 'motor':
      return Math.abs(model.speed) > 1e-3 && model.torque > 0
        ? new MotorDevice(model, ports)
        : null;
  }
}

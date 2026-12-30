import type { ElectricalModel } from '@/entities/types';
import { Controller, SensorContact } from './automation';
import type { Nodes } from '@/systems/network/Network';
import type { Device } from './Device';
import { Oscilloscope } from './Oscilloscope';
import { Switchboard } from './Switchboard';
import { Capacitor, Diode, Inductor, Potentiometer, Relay, Transistor } from './electronic';
import {
  Alternator,
  Battery,
  Fuse,
  MotorDevice,
  Regulator,
  Resistor,
  Solar,
  Supply,
  Switch,
  Transformer,
  WindSource,
} from './power';

export { Fatigue } from './Device';
export { Switchboard, type BoardFlows } from './Switchboard';
export type { Device, ElectricalReading, MotorCommand, Waves } from './Device';
export { Battery, Controller, MotorDevice, Regulator, Resistor, SensorContact, Solar, WindSource };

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
    case 'solar':
      return new Solar(model, ports);
    case 'turbine':
      return new WindSource(model, ports);
    case 'supply':
      return new Supply(model, ports);
    case 'transformer':
      return new Transformer(model, ports);
    case 'alternator':
      return new Alternator(model, ports);
    case 'diode':
      return new Diode(model, ports);
    case 'capacitor':
      return new Capacitor(model, ports);
    case 'inductor':
      return new Inductor(model, ports);
    case 'oscilloscope':
      return new Oscilloscope(ports);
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
    case 'regulator':
      return new Regulator(model, ports);
    case 'switchboard':
      return new Switchboard(model, ports);
    case 'motor':
      return Math.abs(model.speed) > 1e-3 && model.torque > 0
        ? new MotorDevice(model, ports)
        : null;
  }
}

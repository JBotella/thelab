import type { ReactNode } from 'react';

/** Ocho dientes y el agujero del eje. */
const GEAR = (
  <path d="M10.3 5L10.6 2.1L13.4 2.1L13.7 5L15.7 5.8L18 4L20 6L18.2 8.3L19 10.3L21.9 10.6L21.9 13.4L19 13.7L18.2 15.7L20 18L18 20L15.7 18.2L13.7 19L13.4 21.9L10.6 21.9L10.3 19L8.3 18.2L6 20L4 18L5.8 15.7L5 13.7L2.1 13.4L2.1 10.6L5 10.3L5.8 8.3L4 6L6 4L8.3 5.8zM9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0" />
);

const paths = {
  select: <path d="M5 3l14 8-6 1.8L10 19z" />,
  move: <path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3" />,
  rotate: <path d="M20 12a8 8 0 1 1-2.6-5.9M20 3v5h-5" />,
  scale: <path d="M4 20h7v-7H4zM11 4h9v9M20 4l-8 8" />,
  link: <path d="M9 12h6M10 7H7a5 5 0 0 0 0 10h3M14 7h3a5 5 0 0 1 0 10h-3" />,
  power: <path d="M12 3v9M7 6.500a8 8 0 1 0 10 0" />,
  'link.weld': <path d="M3 5h7v14H3zM14 5h7v14h-7zM10 9h4M10 12h4M10 15h4" />,
  'link.hinge': <path d="M12 3v18M12 6h8v12h-8M12 6H5M12 18H5M10 10h4M10 14h4" />,
  'link.slider': <path d="M3 18h18M8 8h8v7H8zM5 5H2M2 5l2-2M2 5l2 2M19 5h3M22 5l-2-2M22 5l-2 2" />,
  'link.rope': (
    <path d="M7 3a3 3 0 1 0 0.1 0M7 9v12M17 3a3 3 0 1 0 0.1 0M4 6v15M17 9v5M15 14h4v4h-4z" />
  ),
  'mechanics.drum': <path d="M4 4v16M20 4v16M4 7h16M4 17h16M7 9h10M7 12h10M7 15h10" />,
  'mechanics.trolley': (
    <path d="M2 4h20M6 7a1.500 1.500 0 1 0 0.1 0M18 7a1.500 1.500 0 1 0 0.1 0M5 9h14v4H5zM12 13v5M10 20a2 2 0 1 0 4 0" />
  ),
  'mechanics.hook': <path d="M12 2a2 2 0 1 0 0.1 0M12 6v8a4 4 0 1 1-6-3" />,
  'link.ball': <path d="M7 14a5 5 0 1 0 10 0 5 5 0 1 0-10 0M12 9V3M4 14a8 8 0 0 0 16 0" />,
  'link.spring': <path d="M12 2v3l-5 2 10 2.500-10 2.500 10 2.500-10 2.500 5 2v3" />,
  'link.belt': (
    <path d="M6 7a5 5 0 0 0 0 10l12-2a3 3 0 0 0 0-6zM5 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0M17 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0" />
  ),
  'mechanics.gear': GEAR,
  'mechanics.bevel': <path d="M3 14h10l-3-6H6zM14 21V11l6-3v10zM8 8V3M20 13h2" />,
  'mechanics.axle': (
    <path d="M3 17L17 3M7 21L21 7M3 17a2.800 2.800 0 1 0 4 4M17 3a2.800 2.800 0 0 1 4 4" />
  ),
  'mechanics.blades': (
    <path d="M12 10a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM12 10l-1-8 3 3-1 5M13.3 12.3l7.4 3.2-4 1.2-4-3.5M10.7 12.3l-6.4 4.9.9-4.1 5-1.8M12 13v9" />
  ),
  'mechanics.wheel': (
    <path d="M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M7 12a5 5 0 1 0 10 0 5 5 0 1 0-10 0M12 7v10M7 12h10" />
  ),
  'mechanics.pulley': <path d="M4 5h16v3l-3 2v4l3 2v3H4v-3l3-2v-4L4 8zM12 2v3M12 19v3" />,
  'motor.servo': <path d="M5 9h14v10H5zM2 11h3M19 11h3M12 9V6M12 6l5-2" />,
  'motor.combustion': (
    <path d="M4 10h9v9H4zM13 11h6v7h-6M15 11v7M17 11v7M8.500 10V4M6 4h5M19 12h2v5h-2M4 21h10" />
  ),
  'motor.electric': <path d="M3 8h13v9H3zM16 11h5v3h-5M6 8V5h7v3M2 20h15M7 8v9M10 8v9M13 8v9" />,
  'motor.traction': (
    <path d="M3 8h12v8H3zM15 11h3v2h-3M6 8V6h6v2M7 8v8M11 8v8M20 7l-1.500 5h3L20 17" />
  ),
  'link.wire': (
    <path d="M4 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0M16 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0M8 6c9 0 1 12 8 12" />
  ),
  'link.cord': <path d="M9 3v4M15 3v4M6 7h12v4a6 6 0 0 1-12 0zM12 17v4" />,
  'electric.switchboard': (
    <path d="M4 2h16v20H4zM7 5h10v7H7zM8 10l2.500-2.500 2 1.500 3.500-3M8 15.500h0.100M12 15.500h0.100M16 15.500h0.100M8 19h0.100M12 19h0.100M16 19h0.100" />
  ),
  'electric.turbine': (
    <path d="M12 9a1.500 1.500 0 1 0 .1 0M12 9V2l1.500 3zM13.300 11.200l6 3.500-3.300 0zM10.700 11.200l-6 3.500 3.300 0zM12 12.500V20M8 22h8v-2H8z" />
  ),
  'electric.hydro': (
    <path d="M2 21h20M8 6a5 5 0 1 0 .1 0M8 11V6M8 11l4.300 2.500M8 11l-4.300 2.500M13 11h2M15 8h6v6h-6zM8 16v5M18 14v7M3 2c1.500 1.500 3-1.500 4.500 0s3-1.500 4.500 0" />
  ),
  'electric.steam': (
    <path d="M2 21h20M3 21V11h7v10M5 11V6h3v5M6.500 4c1-1 0-1.500 1-2.500M10 14h2M12 11l4-1v8l-4-1zM16 14h1M17 10h5v8h-5zM5 18h3" />
  ),
  'electric.solar': (
    <path d="M6 8h15l-3 11H3zM11 8 8 19M16 8l-3 11M4.5 13.5h15M4 5a2 2 0 1 0 0-4M8 4l1.5 1M4 7v1" />
  ),
  'electric.battery': <path d="M3 8h18v11H3zM6 8V5h3v3M15 8V5h3v3M6 13h4M14 13h4M16 11v4" />,
  'electric.pack': (
    <path d="M3 7h18v9H3zM6 7V4h3v3M15 7V4h3v3M6 19a1.500 1.500 0 1 0 3 0M15 19a1.500 1.500 0 1 0 3 0M13 8.500l-2.500 3h3L11 15" />
  ),
  'electric.outlet': <path d="M4 4h16v16H4zM7 12a5 5 0 1 0 10 0 5 5 0 1 0-10 0M10 11v2M14 11v2" />,
  'electric.transformer': (
    <path d="M4 4h5M4 20h5M9 4c4 0 4 4 0 4 4 0 4 4 0 4 4 0 4 4 0 4 4 0 4 4 0 4M20 4h-3M20 20h-3M17 4c-3 0-3 5 0 5-3 0-3 5 0 5-3 0-3 6 0 6" />
  ),
  'electric.supply': (
    <path d="M3 6h18v13H3zM6 12a2.500 2.500 0 1 0 5 0 2.500 2.500 0 1 0-5 0M8.500 12V9.500M15 10h3M15 14h.1M18 14h.1" />
  ),
  'electric.alternator': (
    <path d="M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M7 12c1.700-5 3.300-5 5 0s3.300 5 5 0" />
  ),
  'electric.switch': (
    <path d="M2 16h5M17 16h5M7 16L16 8M7 14.500a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3M17 14.500a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3" />
  ),
  'electric.resistor': <path d="M2 12h3l1.500-4 3 8 3-8 3 8 2-4H22" />,
  'electric.bulb': (
    <path d="M9 17c0-3-4-4-4-8.500a7 7 0 0 1 14 0C19 13 15 14 15 17zM9.500 20h5M10 17l-1-6 3 2 3-2-1 6" />
  ),
  repair: (
    <path d="M14 6a4 4 0 0 1 5-1l-3 3 1 2 2 0 3-2a5 5 0 0 1-7 5L8 20a2 2 0 0 1-3-3l7-7a4.500 4.500 0 0 1 2-4" />
  ),
  'electric.fuse': <path d="M2 12h4M18 12h4M6 8h12v8H6zM6 12c3-4 4 4 6 0s3 4 6 0" />,
  'electronic.diode': <path d="M2 12h6M16 12h6M8 7v10l8-5zM16 7v10" />,
  'electronic.led': (
    <path d="M2 14h6M16 14h6M8 9v10l8-5zM16 9v10M13 6l3-3M17 8l3-3M16 3h0.100M20 5h0.100" />
  ),
  'electronic.capacitor': <path d="M2 12h8M14 12h8M10 5v14M14 5v14" />,
  'electronic.inductor': (
    <path d="M2 15h3c0-7 4.700-7 4.700 0 0-7 4.700-7 4.700 0 0-7 4.600-7 4.600 0h3M5 19h14" />
  ),
  'electronic.oscilloscope': (
    <path d="M2 4h20v15H2zM5 12c1.500-6 3-6 4.500 0s3 6 4.500 0M18 8h.1M18 12h.1M18 16h.1M6 19v2M18 19v2" />
  ),
  'electronic.transistor': (
    <path d="M2 12h6M8 6v12M11 5v4M11 10v4M11 15v4M11 7h7V2M11 17h7v5M11 12h7v5" />
  ),
  'electronic.relay': <path d="M3 4h8v16H3zM3 9h8M3 14h8M14 18l7-9M14 18v4M21 2v4" />,
  'electronic.potentiometer': <path d="M2 16h3l1.500-3 3 6 3-6 3 6 2-3H22M12 11V4M9 7l3-3 3 3" />,
  automation: (
    <path d="M3 6h6v5H3zM15 3h6v5h-6zM15 14h6v5h-6zM9 8.5h3M12 5.500V16.500M12 5.500h3M12 16.500h3" />
  ),
  'automation.button': <path d="M3 14h18v6H3zM7 14v-3h10v3M12 8V2M9 5l3 3 3-3" />,
  'automation.presence': <path d="M3 8h5v8H3zM8 12h3M13 12h2M17 12h1M20 5v14" />,
  'automation.light': <path d="M5 15a7 7 0 0 1 14 0v3H5zM12 5V2M5 8L3 6M19 8l2-2" />,
  'automation.controller': (
    <path d="M5 5h14v14H5zM9 9h6v6H9zM9 5V2M15 5V2M9 22v-3M15 22v-3M5 9H2M5 15H2M22 9h-3M22 15h-3" />
  ),
  'automation.receiver': <path d="M4 12h12v8H4zM14 12V5M11 5a3 3 0 0 1 6 0M8 5a6 6 0 0 1 12 0" />,
  'fluid.tank': <path d="M5 4v16h14V4M5 11c2-1.500 4 1.500 7 0s5 1.500 7 0" />,
  'fluid.main': <path d="M4 20h16M9 20v-6h6v6M12 14V4M8.500 7.500L12 4l3.500 3.500" />,
  'fluid.pump': <path d="M6 12a6 6 0 1 0 12 0 6 6 0 1 0-12 0M2 12h4M18 12h4M10 9l5 3-5 3z" />,
  'fluid.valve': <path d="M2 8l10 5 10-5v10l-10-5-10 5zM12 13V5M8 5h8" />,
  'fluid.solenoid': <path d="M2 11l10 4 10-4v8l-10-4-10 4zM12 15v-4M8 3h8v8H8z" />,
  'fluid.check': <path d="M2 12h5M17 12h5M7 6v12l9-6zM17 6v12" />,
  'fluid.spout': <path d="M6 21V6a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v3M18 13v1M18 18v2M3 21h6" />,
  'fluid.pool': <path d="M3 6v13h18V6M3 10h4M17 10h4M8 7h8v6H8zM5 15h2M10 16h4M17 15h2" />,
  'fluid.hull': <path d="M3 10h18l-3 8H6zM9 10V5h6v5M1 21c2-2 4-2 6 0 2-2 4-2 6 0 2-2 4-2 6 0" />,
  'fluid.turbine': (
    <path d="M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0M12 12c0-3 2-5 4-5M12 12c3 0 5 2 5 4M12 12c0 3-2 5-4 5M12 12c-3 0-5-2-5-4M1 6h6M17 18h6" />
  ),
  'fluid.cylinder': <path d="M7 10h10v11H7zM12 10V3M8 3h8M17 18h4M17 13h4" />,
  'custom.profile': <path d="M4 4h6v9h10v7H4zM16 3l3 3-5 5h-3V8zM7.500 16.500h.01" />,
  'custom.turned': <path d="M12 2v20M7 4h10l-3 5 5 4v3l-5 4H10l-5-4v-3l5-4z" />,
  'link.hose': <path d="M3 5h5v5H3zM8 7.500h3a4 4 0 0 1 0 8 3 3 0 0 0 0 5h5M16 18h5v5h-5z" />,
  'motor.cutaway': (
    <path d="M3 15a4 4 0 1 0 8 0 4 4 0 0 0-8 0zM7 15l8-5M12 5h9v9h-7M12 5v4M15 8h3v3h-3z" />
  ),
  'vehicle.kart': (
    <path d="M4 16H2v-4l5-1 3-4h5l2 4 5 1v4h-2M8 16h8M4 16a2 2 0 1 0 4 0 2 2 0 0 0-4 0zM16 16a2 2 0 1 0 4 0 2 2 0 0 0-4 0z" />
  ),
  'vehicle.sled': (
    <path d="M2 20h20M2 15l7-5h6l7 5zM6 18a1.500 1.500 0 1 0 .1 0M18 18a1.500 1.500 0 1 0 .1 0M8 10.500a4 4 0 0 1 7 0M17 11l4-5v8" />
  ),
  'vehicle.cabin': (
    <path d="M2 14l3-5h7l3 5h7v2H4zM6 18a1.500 1.500 0 1 0 .1 0M14 18a1.500 1.500 0 1 0 .1 0M8 9V6M4 6h9M22 14V9" />
  ),
  'mechanics.tail': <path d="M2 15h17M15 15l3-9h3v9M11 17h11v2H11zM2 13v4" />,
  'motor.propeller': (
    <path d="M9 9h8v5H9zM12 14v5M8 21h9M6 11.500h3M6 3c1.500 3 1.500 5.500 0 8.500-1.500 3-1.500 5.500 0 8.500M17 10.500h3v2h-3" />
  ),
  'motor.rotor': (
    <path d="M9 14h6v6H9zM12 14V9M2 8c3-1.500 7-1.500 10 0 3 1.500 7 1.500 10 0M7 20h10" />
  ),
  'automation.remote': (
    <path d="M3 10h18v9H3zM8 14.500a1.500 1.500 0 1 0 .01 0M16 14.500a1.500 1.500 0 1 0 .01 0M8 13V7M16 13V7M12 10V3" />
  ),
  'automation.autopilot': <path d="M5 5h14v14H5zM12 8l4 7-4-2-4 2zM2 9h3M2 15h3M19 9h3M19 15h3" />,
  'electric.lipo': <path d="M3 9h15v8H3zM18 11h3M18 15h3M8 11l-2 2.500h3.500L8 15.500M13 13h2" />,
  'mechanics.wing': (
    <path d="M1 8c7-2 15-2 22 0-7 1.500-15 1.500-22 0zM9 9v10M15 9v10M7 19h4M13 19h4" />
  ),
  'mechanics.parachute': (
    <path d="M3 11a9 8 0 0 1 18 0zM3 11l8 8M21 11l-8 8M9 11l2.500 8M15 11l-2.500 8M9 11c0-4 1-7 3-8 2 1 3 4 3 8M10 19h4v3h-4z" />
  ),
  'motor.jet': (
    <path d="M4 7h11l5 3v4l-5 3H4zM8 7v10M4 12h4M5.500 9.500h1M5.500 14.500h1M12 7v10M20 12h2" />
  ),
  'motor.rocket': (
    <path d="M12 2c3 2.500 4 5.500 4 9v5H8v-5c0-3.500 1-6.500 4-9zM8 12l-3 4v3l3-2M16 12l3 4v3l-3-2M10 19l2 3 2-3M12 8v2" />
  ),
  'fuel.can': (
    <path d="M5 8h14v13H5zM8 8V4h6v4M16 8V5h2v3M12 11.500c-2 2.500-2.500 3.500-2.500 4.500a2.500 2.500 0 0 0 5 0c0-1-.5-2-2.500-4.500z" />
  ),
  'link.pipe': <path d="M3 7h8a4 4 0 0 1 4 4v10M3 13h4a2 2 0 0 1 2 2v6M3 5v10M7 21h10" />,
  'chemistry.beaker': <path d="M5 3h14M7 3v16a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V3M7 12h10" />,
  'chemistry.erlenmeyer': (
    <path d="M9 3h6M10 3v6L5 19a1.500 1.500 0 0 0 1.500 2h11a1.500 1.500 0 0 0 1.500-2L14 9V3M7.500 14h9" />
  ),
  'chemistry.florence': <path d="M9 3h6M10 3v6.500a6 6 0 0 0-2 11h8a6 6 0 0 0-2-11V3M6 15h12" />,
  'chemistry.tub': (
    <path d="M2 6h20M3 6v11a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6M3 11h18M9 15h.01M14 14h.01" />
  ),
  'chemistry.balloon': (
    <path d="M12 2a6 6 0 0 1 6 6c0 4-3 7-6 7s-6-3-6-7a6 6 0 0 1 6-6zM10.500 17l1.500-2 1.500 2zM12 17c-2 2 2 3 0 5" />
  ),
  'chemistry.tube': <path d="M8 3h8M9 3v15a3 3 0 0 0 6 0V3M9 11h6" />,
  'chemistry.burette': (
    <path d="M5 21h14M6 21V4h6M10 2h5v9h-5zM12.500 11v3M10.500 13h4M12.500 17v1" />
  ),
  'chemistry.heater': (
    <path d="M3 16h18v4H3zM8 12c-2-2 2-3 0-6M12 12c-2-2 2-3 0-6M16 12c-2-2 2-3 0-6" />
  ),
  'chemistry.furnace': (
    <path d="M3 3h18v16H3zM6 6h9v10H6zM18 7v2M18 12v4M5 19v2M19 19v2M9 14c-2-3 2-3 1-6 3 2 3 4 1.500 6" />
  ),
  'chemistry.crucible': <path d="M5 5h14l-2 15H7zM6 10h12M9 14h.01M14 16h.01" />,
  'chemistry.sketch-mould': <path d="M3 5h18v15H3zM7 16V9l5 3 5-3v7zM15 3l2-2 2 2-2 2z" />,
  'chemistry.mould': <path d="M3 7h18v12H3zM7 7v7h10V7M12 2v3M10 4l2 2 2-2" />,
  'chemistry.ice': <path d="M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9" />,
  'chemistry.extinguisher': <path d="M8 21V11a4 4 0 0 1 8 0v10zM12 7V4M9 4h7M9 4 4 6v3M8 14h8" />,
  'chemistry.torch': (
    <path d="M2 9h9v5H2zM11 10.500h3v2h-3zM5 14v6M3 20h5M15 11.500c2-3 4-2 7 0-3 2-5 3-7 0" />
  ),
  'chemistry.ph-probe': <path d="M10 3h4v9l-2 4-2-4zM12 16v2M4 21h16M17 5h3M17 8h3" />,
  'chemistry.thermometer': <path d="M4 3h10v6H4zM6.500 6h5M14 5h4v12M18 17v4M3 21h9M7 9v12" />,
  'optics.thermometer': <path d="M3 6h11v6H9l-1 7H4l1-7H3zM14 9h2M18 5l2-1M18 9h3M18 13l2 1" />,
  'chemistry.thermostat': <path d="M10 13V5a2 2 0 0 1 4 0v8a4 4 0 1 1-4 0zM12 9v7" />,
  'astronomy.table': (
    <path d="M2 13h20l-2 3H4zM10 16l-1 5h6l-1-5M12 6a1.500 1.500 0 1 0 0.1 0M4 7.500c0-2 3.600-3.500 8-3.500s8 1.500 8 3.500-3.600 3.500-8 3.500-8-1.500-8-3.500z" />
  ),
  'astronomy.star': (
    <path d="M12 7a5 5 0 1 0 0.1 0M12 1.500v3M12 19.500v3M1.500 12h3M19.500 12h3M4.600 4.600l2 2M17.400 17.400l2 2M4.600 19.400l2-2M17.400 6.600l2-2" />
  ),
  'astronomy.planet': (
    <path d="M12 6a6 6 0 1 0 0.1 0M6.700 9.500C3 10 1 13 2 15c1.200 2.300 6.500 1.500 12-1.500s8.500-7 7.500-8.500c-.8-1.200-3-1-5.300.5" />
  ),
  'astronomy.comet': <path d="M7 13a4 4 0 1 0 0.1 0M10.500 14L21 3M8 13l7-9M11 17l10-7" />,
  'astronomy.globe': (
    <path d="M12 2.500a7 7 0 1 0 0.1 0M2.500 9.500h19M7 4.800c1.500 6 5 9.500 9.500 9.700M12 16.500V21M8 21.500h8" />
  ),
  'astronomy.moon': <path d="M19 15.500A8.500 8.500 0 1 1 11 3a7 7 0 0 0 8 12.500z" />,
  'measure.scale': <path d="M4 9h16M6 9v3M18 9v3M3 12h18v7H3zM8 15h8" />,
  'measure.dynamometer': (
    <path d="M12 1.500v3M9 4.500h6v12H9zM9 8h3M9 10.500h3M9 13h3M12 16.500V19a2 2 0 1 1-2 2" />
  ),
  'measure.photogate': <path d="M4 20V5h3v11h10V5h3v15zM7 8h2M11 8h2M15 8h2" />,
  'measure.multimeter': (
    <path d="M6 2h12v20H6zM8.500 5h7v4h-7zM12 12a2.500 2.500 0 1 0 0.1 0M12 12.500v2M9 19.500h1M14 19.500h1" />
  ),
  'measure.anemometer': (
    <path d="M12 6v16M8 22h8M12 6H5M12 6h7M12 6v-3M5 4a2 2 0 0 0 0 4zM19 4a2 2 0 0 0 0 4zM12 12h6l2-2v4l-2-2M12 12H7" />
  ),
  'measure.clamp': (
    <path d="M7 11h10v11H7zM9.500 13.500h5v3h-5zM10 11V9.500a4 4 0 1 1 4 0V11M10 19.500h4" />
  ),
  'measure.manometer': (
    <path d="M12 3a6.500 6.500 0 1 0 0.1 0M12 9.500l3-3M12 16v5M8.500 9.500h1M12 5.500v1M9 21h6" />
  ),
  'measure.rangefinder': <path d="M2 8h9v8H2zM11 11h2v2h-2zM15 12h2M19 12h1M22 6v12M4 11h4" />,
  'gas.belljar': (
    <path d="M3 20h18v2H3zM6 20V10a6 6 0 0 1 12 0v10M12 4V2M10 15a2 2 0 1 0 0.1 0M14 11.500a1 1 0 1 0 0.1 0" />
  ),
  'gas.syringe': <path d="M2 9v6M2 12h5M7 8h10v8H7zM17 12h3M20 10v4M11 8v8M9 8v2M13 8v2M15 8v2" />,
  'gas.bottle': <path d="M8 22V10c0-2 2-3 2-5V3h4v2c0 2 2 3 2 5v12zM8 14h8M7 3h10" />,
  'gas.steam': (
    <path d="M3 21h18M4 21V11h7v10M6 11V6h3v5M7.500 3c1-1 0-1.500 1-2.500M17 11a4 4 0 1 0 0.1 0M11 15h6" />
  ),
  'gas.particles': (
    <path d="M3 3h18v18H3zM8 7a1 1 0 1 0 0.1 0M15 8a1 1 0 1 0 0.1 0M10 13a1 1 0 1 0 0.1 0M17 15a1 1 0 1 0 0.1 0M7 17a1 1 0 1 0 0.1 0" />
  ),
  'wave.fork': <path d="M8 2v7a4 4 0 0 0 8 0V2M12 13v5M6 18h12v4H6z" />,
  'wave.speaker': (
    <path d="M4 3h12v18H4zM10 10a3.500 3.500 0 1 0 0.1 0M10 5.500a1 1 0 1 0 0.1 0M19 9a4 4 0 0 1 0 6" />
  ),
  'wave.microphone': (
    <path d="M3 8h18v12H3zM5 14c1.500-5 3-5 4.500 0s3 5 4.500 0 3-5 4.500 0M12 8V3M10 3h4" />
  ),
  'wave.string': <path d="M3 7v10M21 7v10M3 12c3-6 6-6 9 0s6 6 9 0M3 12c3 6 6 6 9 0s6-6 9 0" />,
  'wave.tube': <path d="M2 8h20M2 16h20M15 8v8M15 12h8M2 12c4-4 8-4 13 0M2 12c4 4 8 4 13 0" />,
  'wave.tank': (
    <path d="M3 5h18v14H3zM8 12a1 1 0 1 0 0.1 0M8 8.500a3.500 3.500 0 0 1 0 7M8 6a6 6 0 0 1 0 12M17 5v4M17 11v2M17 15v4" />
  ),
  waves: <path d="M2 12c2-7 4-7 6.500 0s4.500 7 7 0 4.500-7 6.500 0" />,
  'separation.electrolysis': (
    <path d="M6 3v14M10 3v14M14 3v14M18 3v14M6 3h4M14 3h4M6 17h12M4 21h16M8 8a1 1 0 1 0 0.1 0M8 12a1 1 0 1 0 0.1 0M16 10a1 1 0 1 0 0.1 0" />
  ),
  'separation.cell': <path d="M4 9h16v12H4zM8 3v14M16 3v14M4 13h16M6 3h4M15 1v4M14 3h4" />,
  'separation.still': <path d="M6 3v7a5 5 0 1 0 3 0V3M9 5l9 9M9 8l7 7M16 16h5v5h-5zM5 15h5" />,
  'separation.crystals': <path d="M12 2l6 6-6 13L6 8zM6 8h12M12 2v19M2 21h5l-2-5zM17 21h5l-3-4z" />,
  'separation.paper': <path d="M8 2h8v17H8zM8 6h8M8 10h8M8 13h8M4 16v5h16v-5" />,
  separation: <path d="M9 2v6l-6 11a2 2 0 0 0 2 3h14a2 2 0 0 0 2-3L15 8V2M7 2h10M6 15h12" />,
  'ground.press': (
    <path d="M4 21h16M6 21V4M18 21V4M4 4h16M9 9h6M9 15h6M12 4v5M12 15v6M11 9v6M13 9v6" />
  ),
  'ground.shaker': (
    <path d="M3 14h18v3H3zM7 20a1 1 0 1 0 0.1 0M17 20a1 1 0 1 0 0.1 0M9 14V8h6v6M2 9l2 2M2 7l3 1M22 9l-2 2M22 7l-3 1" />
  ),
  'ground.tower': <path d="M6 22L8 3h9l1 19M7 8h10M7 13h11M6 18h12M12 3v19M4 22h16" />,
  'ground.seismograph': <path d="M3 5h18v14H3zM3 12h4l1-3 2 7 2-10 2 9 1-3h6" />,
  ground: (
    <path d="M2 21h20M4 21V9h6v12M14 21V4h6v17M4 13h6M4 17h6M14 9h6M14 14h6M11 6l1 3-1 3 1 3" />
  ),
  'biology.microscope': <path d="M5 21h14M9 18h8M10 3l4 2-4 9-4-2zM13 7a7 7 0 0 1 3 13M5 15h7" />,
  'biology.dish': (
    <path d="M12 4a8 8 0 1 0 0.1 0M9 9a1.500 1.500 0 1 0 0.1 0M15 10a1 1 0 1 0 0.1 0M12 15a2 2 0 1 0 0.1 0" />
  ),
  'biology.plant': (
    <path d="M7 15h10l-1.500 7h-7zM12 15V7M12 10C8 10 6 8 6 5c4 0 6 2 6 5M12 8c0-3 2-5 6-5 0 3-2 5-6 5" />
  ),
  'biology.waterweed': (
    <path d="M5 3v18h11V3M5 8h11M10 20V11M10 14l-3-2M10 14l3-2M10 18l-3-2M10 18l3-2M12 6a1 1 0 1 0 0.1 0M19 5l3-2M19 8h3M19 11l3 2" />
  ),
  biology: (
    <path d="M8 2c0 7 8 5 8 10s-8 4-8 10M16 2c0 7-8 5-8 10s8 4 8 10M9 5h6M9 19h6M10 9h4M10 15h4" />
  ),
  'quantum.source': (
    <path d="M12 12m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0M10 8.500 7.500 4.200M14 8.500l2.500-4.300M8 12H3M16 12h5M10 15.500l-2.500 4.300M14 15.500l2.500 4.300" />
  ),
  'quantum.geiger': <path d="M10 5h11v14H10zM13 8h5v4h-5zM10 15H2v3h8M4 11l-2-2M6 10V7M13 16h5" />,
  'quantum.shield': <path d="M10 3h4v16h-4zM7 21h10M2 8h5M2 12h5M2 16h5M17 12h5" />,
  'quantum.cloud': <path d="M3 5h18v14H3zM5 16l12-9M8 9l3 1M13 15l4-1 1 2M7 13l2 3" />,
  'quantum.slits': (
    <path d="M2 12h6M10 3v6M10 11v2M10 15v6M18 3v18M21 4v2M21 9v2M21 13v2M21 18v2M10 10l8-4M10 14l8 4" />
  ),
  'quantum.photocell': (
    <path d="M6 12a7 5 0 1 0 14 0a7 5 0 1 0-14 0M9 9v6M17 9v6M1 6l5 4M1 10l5 2M9 17v4M17 17v4M12 12h2" />
  ),
  quantum: (
    <path d="M12 11a1 1 0 1 0 0.1 0M12 8a10 4 0 1 0 0.1 0M8.500 6a10 4 60 1 0 0.1 0M15.500 6a10 4 120 1 0 0.1 0" />
  ),
  'ballistics.gun': <path d="M2 9h18v4H2zM5 13v6h8v-6M2 7v8M20 8v6M3 21h13" />,
  'ballistics.target': <path d="M12 3v18M9 3h6v18H9zM2 12h5M5 10l2 2-2 2M17 12h5" />,
  'ballistics.chronograph': <path d="M4 20V5h4M20 20V5h-4M2 20h20M2 11h17M16 8l3 3-3 3" />,
  'ballistics.pendulum': <path d="M4 3h16M9 3l3 11M15 3l3 11M10 14h9v6h-9zM2 17h5M5 15l2 2-2 2" />,
  'ballistics.fireTest': <path d="M3 3h18v18H3zM16 3v18M8 18c-4-4 1-6 0-11 4 3 5 8 0 11M19 9v6" />,
  'ballistics.charge': (
    <path d="M12 9a3 3 0 1 0 0.1 0M12 2v3M12 19v3M2 12h4M18 12h4M5 5l2 2M17 17l2 2M19 5l-2 2M5 19l2-2" />
  ),
  'ballistics.dummy': (
    <path d="M12 2a2.500 2.500 0 1 0 0.1 0M8 9h8l1 7M8 9l-1 7M9.500 9v7l-1 6M14.500 9v7l1 6M9.500 16h5" />
  ),
  'ballistics.pressureGauge': (
    <path d="M7 12h10v9H7zM12 12V6M10 3h4v3h-4zM19 4a6 6 0 0 1 0 8M5 4a6 6 0 0 0 0 8" />
  ),
  ballistics: <path d="M3 9h10c4 0 7 1.500 8 3-1 1.500-4 3-8 3H3zM7 9v6M2 5h6M2 19h6" />,
  gases: (
    <path d="M3 8h11a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h8a2.500 2.500 0 1 1-2.500 2.500" />
  ),
  'magnet.bar': <path d="M3 9h18v6H3zM12 9v6M6 11v2M17 12h2" />,
  'magnet.coil': <path d="M10 2h4v20h-4zM7 6h10M7 9h10M7 12h10M7 15h10M7 18h10" />,
  'magnet.wire': (
    <path d="M2 12h20M8 12a4 7 0 1 0 8 0 4 7 0 1 0-8 0M10.500 12a1.500 3.500 0 1 0 3 0" />
  ),
  'magnet.compass': (
    <path d="M12 2.500a9.500 9.500 0 1 0 0.1 0M12 5l2.500 7L12 19l-2.500-7zM9.500 12h5" />
  ),
  'magnet.filings': (
    <path d="M9 10h6v4H9zM15 8c4-3 5-2 5 0M15 16c4 3 5 2 5 0M9 8C5 5 4 6 4 8M9 16c-4 3-5 2-5 0M17 12h4M3 12h4M12 3v4M12 17v4" />
  ),
  'magnet.teslameter': <path d="M3 6h9v14H3zM5 8.500h5v4H5zM12 9h9M21 7.500v3M6 16h3" />,
  'magnet.rotor': <path d="M4 21h16M6 21V4M18 21V4M6 6h12M9 9h6v8H9zM12 2v7M12 17v4" />,
  magnetism: <path d="M5 3h4v9a3 3 0 0 0 6 0V3h4v9a7 7 0 0 1-14 0zM5 7h4M15 7h4M12 21v2" />,
  measure: <path d="M3 8h18v8H3zM7 8v4M11 8v3M15 8v4M19 8v3" />,
  guide: (
    <path d="M12 6c-2-1.500-5-2-9-2v14c4 0 7 .5 9 2 2-1.500 5-2 9-2V4c-4 0-7 .5-9 2zM12 6v14" />
  ),
  blueprints: <path d="M5 3h14v18l-7-5-7 5zM9 8h6M12 5v6" />,
  magnet: <path d="M5 4h4v8a3 3 0 0 0 6 0V4h4v8a7 7 0 0 1-14 0zM5 8h4M15 8h4" />,
  rename: <path d="M4 20l1-5L16 4l4 4L9 19zM13 7l4 4" />,
  autosave: (
    <path d="M4 12a8 8 0 0 1 14-5.300L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.300L4 15M4 20v-5h5" />
  ),
  play: <path d="M7 4l13 8-13 8z" />,
  pause: <path d="M8 5v14M16 5v14" />,
  stop: <path d="M6 6h12v12H6z" />,
  home: <path d="M3 11.500L12 4l9 7.500M5.500 9.500V20h13V9.500M10 20v-6h4v6" />,
  calculator: (
    <path d="M6 3h12v18H6zM9 6.500h6v3H9zM9 13h.1M12 13h.1M15 13h.1M9 17h.1M12 17h.1M15 17h.1" />
  ),
  weather: (
    <path d="M7 19h10a4 4 0 0 0 .4-8A6 6 0 0 0 6 12.200 3.500 3.500 0 0 0 7 19zM8.500 7.200A4 4 0 0 0 4 9.500M5 2v2M1 6h2M9.500 3.500L8.500 5" />
  ),
  settings: (
    <path d="M12 9a3 3 0 1 0 0.1 0M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1l2.1-2.1M17 7l2.1-2.1" />
  ),
  reset: <path d="M4 12a8 8 0 1 0 2.600-5.900M4 3v5h5" />,
  undo: <path d="M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3" />,
  redo: <path d="M16 5l4 4-4 4M20 9H10a5 5 0 0 0 0 10h3" />,
  snap: <path d="M4 4h16v16H4zM4 9.3h16M4 14.6h16M9.3 4v16M14.6 4v16" />,
  duplicate: <path d="M8 8h12v12H8zM16 8V4H4v12h4" />,
  delete: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />,
  'primitive.box': <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9" />,
  'primitive.sphere': <path d="M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0c0 2 4 3.5 9 3.5s9-1.5 9-3.5" />,
  'primitive.cylinder': (
    <path d="M5 6c0-1.7 3.1-3 7-3s7 1.3 7 3-3.1 3-7 3-7-1.3-7-3v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6" />
  ),
  'primitive.cone': (
    <path d="M12 3L4 18c0 1.7 3.6 3 8 3s8-1.3 8-3zM4 18c0-1.7 3.6-3 8-3s8 1.3 8 3" />
  ),
  'primitive.plate': <path d="M2 13l10-5 10 5-10 5zM2 13v2l10 5 10-5v-2" />,
  'primitive.ramp': <path d="M3 18L17 6v9M3 18l12 2 6-5M17 6l4 2v7M15 20l6-12" />,
  'primitive.bar': <path d="M4 18L18 4M6 20L20 6M4 18l2 2M18 4l2 2" />,
  'primitive.tube': (
    <path d="M5 6a7 3 0 1 0 14 0 7 3 0 1 0-14 0M9 6a3 1.2 0 1 0 6 0 3 1.2 0 1 0-6 0M5 6v12a7 3 0 0 0 14 0V6" />
  ),
  'structure.beam': <path d="M5 4h14v4h-5v8h5v4H5v-4h5V8H5z" />,
  'structure.bracket': <path d="M5 3h4v12h12v4H5zM9 15l7-7" />,
  'structure.frame': <path d="M3 3h18v18H3zM7 7h10v10H7z" />,
  construction: <path d="M3 21V9l9-6 9 6v12zM9 21v-7h6v7" />,
  mechanics: GEAR,
  motors: <path d="M4 8h12v9H4zM16 11h5v3h-5M7 8V5h6v3M4 20h12" />,
  electricity: <path d="M13 2L5 14h6l-1 8 9-13h-6z" />,
  electronics: (
    <path d="M7 7h10v10H7zM10 7V3M14 7V3M10 21v-4M14 21v-4M7 10H3M7 14H3M21 10h-4M21 14h-4" />
  ),
  fluids: <path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z" />,
  'optics.laser': <path d="M3 9h9v6H3zM12 12h9M17 9l1 1M17 15l1-1" />,
  'optics.lamp': <path d="M3 9h6l3-3v12l-3-3H3zM15 12h6M15 8l5-3M15 16l5 3" />,
  'optics.mirror': <path d="M4 20h16M3 5l9 13 9-13M12 5v3M12 11v3" />,
  'optics.converging': <path d="M12 3c4 5 4 13 0 18-4-5-4-13 0-18zM2 8h7M2 16h7M15 9l7 3-7 3" />,
  'optics.diverging': (
    <path d="M8 3h8c-3 6-3 12 0 18H8c3-6 3-12 0-18zM2 12h7M16 10l6-4M16 14l6 4" />
  ),
  'optics.prism': <path d="M12 4l8 15H4zM1 14l7-2M16 11l7 1M16 12l7 3M16 13l6 5" />,
  optics: <path d="M12 4l8 15H4zM1 14l7-2M16 11l7 1M16 12l7 3M16 13l6 5" />,
  astronomy: (
    <path d="M12 6a6 6 0 1 0 0.1 0M6.700 9.500C3 10 1 13 2 15c1.200 2.300 6.500 1.500 12-1.500s8.500-7 7.500-8.500c-.8-1.200-3-1-5.300.5" />
  ),
  chemistry: <path d="M9 3h6M10 3v6L4 19c-.6 1.200 0 2 1 2h14c1 0 1.600-.8 1-2L14 9V3M7 15h10" />,
} satisfies Record<string, ReactNode>;

/** Los componentes sin icono propio usan el del cubo. */
export function Icon({ name }: { name: string }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      {paths[name as keyof typeof paths] ?? paths['primitive.box']}
    </svg>
  );
}

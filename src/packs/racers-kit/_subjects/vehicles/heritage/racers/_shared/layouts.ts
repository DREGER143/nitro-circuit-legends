// Pack-local dimensions in metres. The validator compares the resulting surfaces and pivots
// against the independent game manifest so this source travels with its pinned copy.
export const kartLayouts = {
  classic: {
    length: 2.05,
    width: 1.506,
    height: 0.803,
    wheelbase: 1.24,
    track: 1.16,
    wheelRadius: 0.2,
    seat: [0, 0.3, -0.28],
    hands: [0.17, 0.66, 0.26],
  },
  sprint: {
    length: 2.25,
    width: 1.466,
    height: 0.716,
    wheelbase: 1.34,
    track: 1.12,
    wheelRadius: 0.19,
    seat: [0, 0.27, -0.32],
    hands: [0.17, 0.62, 0.24],
  },
  buggy: {
    length: 2.1565,
    width: 1.638,
    height: 1.712,
    wheelbase: 1.3,
    track: 1.22,
    wheelRadius: 0.27,
    seat: [0, 0.4, -0.26],
    hands: [0.17, 0.76, 0.28],
  },
  heavy: {
    length: 2.2,
    width: 1.70,
    height: 0.703,
    wheelbase: 1.3,
    track: 1.24,
    wheelRadius: 0.23,
    seat: [0, 0.33, -0.3],
    hands: [0.17, 0.69, 0.26],
  },
} as const;
// Hip and palm centres in vehicle space. Effects are attached where the keels and bells are built.
export const craftLayouts = {
  twin: { hoverHeight: 0.42, seat: [0, 0.67, -0.3], hands: [0.24, 0.97, 0.17] },
  dart: { hoverHeight: 0.38, seat: [0, 0.62, -0.63], hands: [0.22, 0.92, -0.14] },
  wedge: { hoverHeight: 0.4, seat: [0, 0.66, -0.18], hands: [0.24, 0.96, 0.27] },
  heavy: { hoverHeight: 0.44, seat: [0, 0.73, -0.24], hands: [0.26, 1.03, 0.24] },
} as const;

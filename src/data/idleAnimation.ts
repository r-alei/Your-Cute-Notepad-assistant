const idleAnimation = {
  v: "5.7.4",
  fr: 30,
  ip: 0,
  op: 120,
  w: 180,
  h: 180,
  nm: "Ralle idle sparkles",
  ddd: 0,
  assets: [],
  layers: [
    {
      ddd: 0,
      ind: 1,
      ty: 4,
      nm: "sparkle",
      sr: 1,
      ks: {
        o: { a: 1, k: [{ t: 0, s: [0] }, { t: 25, s: [75] }, { t: 55, s: [0] }, { t: 120, s: [0] }] },
        r: { a: 1, k: [{ t: 0, s: [0] }, { t: 55, s: [90] }] },
        p: { a: 0, k: [145, 35, 0] },
        a: { a: 0, k: [0, 0, 0] },
        s: { a: 1, k: [{ t: 0, s: [30, 30, 100] }, { t: 35, s: [100, 100, 100] }] }
      },
      ao: 0,
      shapes: [
        { ty: "el", p: { a: 0, k: [0, 0] }, s: { a: 0, k: [13, 13] }, nm: "dot" },
        { ty: "fl", c: { a: 0, k: [1, 0.78, 0.34, 1] }, o: { a: 0, k: 100 }, r: 1, nm: "fill" }
      ],
      ip: 0,
      op: 120,
      st: 0,
      bm: 0
    },
    {
      ddd: 0,
      ind: 2,
      ty: 4,
      nm: "small sparkle",
      sr: 1,
      ks: {
        o: { a: 1, k: [{ t: 0, s: [0] }, { t: 60, s: [0] }, { t: 80, s: [55] }, { t: 110, s: [0] }] },
        r: { a: 0, k: 0 },
        p: { a: 0, k: [35, 70, 0] },
        a: { a: 0, k: [0, 0, 0] },
        s: { a: 0, k: [100, 100, 100] }
      },
      ao: 0,
      shapes: [
        { ty: "el", p: { a: 0, k: [0, 0] }, s: { a: 0, k: [8, 8] }, nm: "dot" },
        { ty: "fl", c: { a: 0, k: [1, 0.54, 0.49, 1] }, o: { a: 0, k: 100 }, r: 1, nm: "fill" }
      ],
      ip: 0,
      op: 120,
      st: 0,
      bm: 0
    }
  ]
};

export default idleAnimation;

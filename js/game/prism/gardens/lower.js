import {
  bed, visit, mint, amber, violet, mintBud, amberBud, violetBud,
  mintRing, amberRing, violetRing, risingMirror, fallingMirror, relay, gate, wall,
} from './bed.js';

export const LOWER_GARDENS = [
  ...visit(0, 'hedgerows', [
    bed('dew-ladder', 'Tauleiter', 1, [amber], [
      amberBud(139, 120), amberBud(202, 121), amberBud(82, 157),
    ], [wall(161, 202, 85, 15)]),
    bed('clover-arch', 'Kleebogen', 1, [violet], [
      violetBud(335, 289), violetBud(246, 231), violetBud(185, 211),
      violetBud(165, 290),
    ], [wall(200, 286, 77, 14)]),
    bed('hedge-gap', 'Zaunlücke', 1, [mint], [
      mintBud(93, 239), mintBud(144, 153), mintBud(91, 317),
    ], [wall(36, 374, 97, 19), wall(171, 374, 45, 19)]),
    bed('nettle-nook', 'Nesselwinkel', 2, [mint, amber], [
      mintBud(138, 104), mintBud(52, 88), amberBud(318, 250),
      amberBud(244, 284),
    ], [wall(63, 184, 50, 15)]),
    bed('the-shard', 'Die Scherbe', 2, [violet], [
      violetBud(196, 153), violetBud(284, 160),
    ], [wall(233, 111, 14, 83)]),
    bed('sparrow-gate', 'Spatzentor', 2, [amber], [
      amberBud(255, 104), amberBud(357, 127), amberBud(309, 216),
      amberBud(81, 269),
    ], [wall(134, 294, 84, 21), wall(250, 294, 74, 21)]),
    bed('thistle-fringe', 'Distelsaum', 2, [violet], [
      violetBud(156, 227), violetBud(87, 294), violetBud(81, 188),
      amberRing(251, 423), amberBud(330, 258),
    ], [wall(111, 375, 46, 12)]),
    bed('three-furrows', 'Drei Furchen', 3, [violet, mint], [
      mintBud(183, 139), mintBud(255, 133), violetBud(115, 228),
      violetBud(69, 278),
    ], [wall(212, 70, 14, 117)]),
    bed('stone-alley', 'Steingasse', 2, [mint], [
      mintBud(274, 227), mintBud(361, 186), mintBud(195, 207),
      mintBud(367, 80), violetRing(128, 249), violetBud(88, 121),
      violetBud(157, 128),
    ], [wall(192, 320, 42, 20), wall(272, 320, 83, 20)]),
  ]),
  ...visit(1, 'bends', [
    bed('pebble-bend', 'Kieselkehre', 1, [amber], [
      risingMirror(170, 223), amberBud(361, 250), amberBud(361, 331),
    ], [wall(268, 374, 76, 13)]),
    bed('overhang', 'Überhang', 1, [amber], [
      fallingMirror(253, 307), amberBud(128, 334), amberBud(76, 378),
      amberBud(197, 386),
    ], [wall(108, 428, 114, 13)]),
    bed('copper-leaf', 'Kupferblatt', 1, [mint], [
      violetRing(144, 358), risingMirror(83, 220), violetBud(261, 298),
      violetBud(162, 281),
    ]),
    bed('petal-hook', 'Blütenhaken', 1, [amber], [
      risingMirror(167, 304), mintRing(225, 316), mintBud(281, 328),
      mintBud(295, 393), mintBud(298, 260),
    ]),
    bed('bank-crossing', 'Uferwechsel', 2, [mint, amber], [
      risingMirror(205, 334), amberBud(346, 338), mintBud(353, 213),
      mintBud(356, 131),
    ], [wall(284, 391, 40, 13)]),
    bed('the-chalice', 'Der Kelch', 2, [violet], [
      fallingMirror(225, 311), violetBud(99, 321), violetBud(51, 389),
      mintRing(274, 404), mintBud(347, 286), mintBud(308, 350),
    ], [wall(88, 432, 96, 13)]),
    bed('silk-bridge', 'Seidensteg', 2, [amber], [
      mintRing(151, 381), risingMirror(96, 264), mintBud(230, 327),
      mintBud(187, 267), mintBud(296, 292), amberBud(351, 306),
    ]),
    bed('under-the-arbour', 'Unter der Laube', 2, [violet], [
      fallingMirror(250, 316), mintRing(179, 331), mintBud(110, 345),
      mintBud(64, 263), violetBud(197, 163), violetBud(123, 128),
    ], [wall(118, 234, 58, 12)]),
    bed('crooked-timber', 'Krummholz', 2, [violet, mint], [
      fallingMirror(240, 361), fallingMirror(79, 394), violetBud(127, 161),
      violetBud(162, 218), mintBud(84, 209), mintBud(87, 123),
    ], [wall(133, 271, 57, 13)]),
  ]),
  ...visit(2, 'sluices', [
    bed('water-step', 'Wassertritt', 1, [amber], [
      relay(230, 400), amberBud(275, 147), amberBud(357, 121),
    ], [], [gate(196, 213, 134, 12)]),
    bed('sleeping-vein', 'Schlafende Ader', 1, [amber], [
      relay(174, 395), amberBud(89, 131), amberBud(97, 230),
      amberBud(172, 266),
    ], [], [gate(66, 175, 54, 12)]),
    bed('willow-latch', 'Weidenriegel', 2, [violet], [
      relay(252, 397), violetBud(349, 137), violetBud(360, 66),
      violetBud(243, 132), violetBud(126, 150),
    ], [], [gate(190, 205, 203, 12)]),
    bed('well-key', 'Brunnenschlüssel', 2, [amber], [
      relay(352, 459), amberBud(337, 109), amberBud(250, 124),
      amberBud(290, 67),
    ], [], [gate(28, 412, 364, 12)]),
    bed('sluice-flower', 'Schleusenblüte', 2, [violet], [
      relay(193, 396), amberRing(174, 276), amberBud(152, 134),
      amberBud(238, 163), violetBud(302, 182), violetBud(371, 243),
    ], [wall(284, 322, 78, 12)], [gate(112, 203, 103, 12)]),
    bed('side-channel', 'Am Seitenarm', 2, [amber], [
      relay(163, 388), amberBud(53, 107), amberBud(66, 197),
      amberBud(128, 99), violetRing(280, 360), violetBud(366, 179),
    ], [], [gate(29, 146, 63, 12)]),
    bed('crane-weir', 'Kranichwehr', 3, [amber], [
      relay(338, 461), mintRing(121, 332), mintBud(64, 220),
      mintBud(127, 211), amberBud(286, 309),
    ], [], [gate(28, 410, 364, 12)]),
    bed('leaf-lock', 'Grüne Schleuse', 2, [amber], [
      mintRing(198, 412), relay(186, 322), mintBud(170, 198),
      mintBud(76, 218), amberBud(353, 253), amberBud(365, 357),
    ], [], [gate(118, 255, 119, 12)]),
    bed('bridge-watch', 'Brückenwache', 2, [amber], [
      relay(169, 394), amberBud(72, 129), amberBud(137, 134),
      amberBud(223, 182), risingMirror(186, 263), amberBud(360, 280),
      amberBud(280, 289),
    ], [wall(242, 344, 95, 13)], [gate(50, 199, 94, 12)]),
  ]),
  ...visit(0, 'layers', [
    bed('single-file', 'Hintereinander', 2, [mint, amber], [
      amberBud(180, 373), mintBud(139, 186),
    ]),
    bed('inner-lining', 'Innenfutter', 2, [amber], [
      amberBud(229, 285), violetRing(236, 204), violetBud(243, 123),
    ]),
    bed('onion-skin', 'Zwiebelhaut', 3, [violet, mint], [
      violetBud(282, 339), mintBud(348, 183), mintBud(210, 93),
      mintBud(143, 146),
    ]),
    bed('coloured-pith', 'Farbmark', 3, [amber], [
      amberBud(195, 286), mintRing(189, 192), mintBud(182, 97),
      mintRing(284, 392), mintBud(356, 280), mintBud(346, 182),
    ]),
    bed('bark-cleft', 'Rindenspalt', 3, [amber, violet], [
      violetBud(229, 305), amberBud(240, 181), amberBud(169, 293),
      amberBud(71, 287),
    ], [wall(85, 348, 48, 12)]),
    bed('second-harvest', 'Zweite Ernte', 3, [violet, mint], [
      violetBud(190, 298), amberRing(183, 225), amberBud(176, 152),
      fallingMirror(273, 345), mintBud(141, 396),
    ], [wall(154, 450, 40, 13)]),
    bed('split-root', 'Geteilte Wurzel', 4, [mint, amber], [
      mintBud(171, 344), amberBud(132, 179), mintBud(169, 113),
      mintBud(245, 100),
    ], [wall(200, 52, 14, 105)]),
    bed('seed-case', 'Kerngehäuse', 3, [mint, amber], [
      mintBud(193, 326), violetRing(182, 205), violetBud(171, 84),
      amberBud(305, 313), amberBud(297, 211),
    ], [wall(204, 391, 35, 19), wall(295, 391, 57, 19)]),
    bed('three-layers', 'Drei Schichten', 4, [amber, violet], [
      amberBud(287, 313), violetBud(341, 177), mintRing(146, 369),
      mintBud(60, 184), mintBud(60, 252), amberBud(287, 116),
    ]),
  ]),
  ...visit(1, 'dyeworks', [
    bed('inkwell', 'Tintenfass', 2, [amber], [
      risingMirror(174, 302), mintRing(239, 313), mintBud(302, 324),
      mintBud(358, 259), violetRing(251, 373), violetBud(309, 179),
    ]),
    bed('last-drop', 'Letzter Tropfen', 2, [violet], [
      mintRing(221, 407), amberRing(232, 307), amberBud(245, 183),
      amberBud(312, 166), violetBud(131, 225), violetBud(172, 303),
    ]),
    bed('glass-stem', 'Glasstiel', 2, [mint], [
      amberRing(189, 352), risingMirror(169, 208), amberBud(322, 229),
      amberBud(253, 263), amberBud(263, 198), mintBud(323, 158),
      mintBud(230, 106),
    ], [wall(190, 298, 66, 19), wall(300, 298, 72, 19)]),
    bed('sap-run', 'Saftrinne', 3, [mint], [
      amberRing(305, 261), amberBud(363, 109), amberBud(302, 193),
      amberBud(233, 126), mintBud(157, 311), amberRing(127, 200),
      amberBud(97, 88),
    ]),
    bed('safflower', 'Färberdistel', 2, [amber], [
      risingMirror(164, 285), violetRing(256, 304), violetBud(345, 322),
      violetBud(275, 386), amberBud(365, 91), amberBud(298, 92),
      amberBud(208, 148),
    ], [wall(260, 158, 48, 16)]),
    bed('litmus', 'Lackmus', 2, [violet], [
      amberRing(196, 406), mintRing(183, 303), mintBud(166, 178),
      mintBud(75, 202), mintBud(242, 165), fallingMirror(258, 243),
      violetBud(64, 278), violetBud(101, 351),
    ], [wall(112, 396, 47, 13)]),
    bed('dye-spindle', 'Farbspindel', 3, [violet, mint], [
      amberRing(173, 377), risingMirror(139, 257), amberBud(350, 317),
      amberBud(343, 246), mintBud(244, 333), violetBud(274, 178),
    ]),
    bed('blue-print', 'Blaudruck', 3, [violet], [
      fallingMirror(284, 314), amberRing(215, 340), amberBud(149, 365),
      amberBud(79, 361), violetBud(91, 131), violetBud(167, 141),
    ], [wall(122, 84, 14, 110)]),
    bed('three-pigments', 'Drei Pigmente', 3, [mint], [
      amberRing(202, 384), violetRing(195, 259), violetBud(185, 107),
      violetBud(151, 166), violetRing(293, 267), violetBud(359, 77),
      violetBud(370, 167), mintBud(281, 114), mintBud(203, 55),
    ]),
  ]),
  ...visit(2, 'locks', [
    bed('key-bit', 'Schlüsselbart', 3, [amber], [
      relay(74, 454), amberBud(345, 263), amberBud(307, 354),
      amberBud(85, 247),
    ], [wall(165, 383, 89, 21), wall(304, 383, 88, 21)], [gate(28, 412, 364, 12)]),
    bed('turnpike', 'Schlagbaum', 2, [amber], [
      relay(238, 387), amberBud(302, 104), amberBud(228, 54),
      risingMirror(97, 264), amberBud(349, 381), amberBud(295, 343),
    ], [wall(229, 433, 83, 13)], [gate(216, 178, 139, 12)]),
    bed('chain-latch', 'Kettenriegel', 2, [amber, violet], [
      relay(208, 389), violetBud(203, 110), violetBud(243, 200),
      violetBud(178, 207), amberBud(279, 155), amberBud(359, 207),
    ], [wall(266, 321, 74, 17)], [gate(198, 149, 51, 12)]),
    bed('twin-chamber', 'Doppelkammer', 3, [violet, mint], [
      relay(88, 455), mintBud(178, 208), mintBud(252, 223),
    ], [wall(208, 174, 14, 83)], [gate(28, 410, 364, 12)]),
    bed('wind-lever', 'Windhebel', 2, [mint], [
      relay(227, 394), fallingMirror(242, 289), mintBud(91, 311),
      mintBud(139, 394), amberRing(298, 368), amberBud(365, 263),
    ], [], [gate(72, 347, 87, 12)]),
    bed('lock-cottage', 'Schleusenhaus', 3, [amber, violet], [
      mintRing(203, 408), relay(197, 314), mintBud(189, 185),
      mintBud(280, 237), violetBud(249, 346), amberBud(296, 148),
    ], [], [gate(150, 244, 86, 12)]),
    bed('holding-pond', 'Speicherbecken', 4, [amber, violet], [
      relay(76, 457), amberBud(195, 299), mintRing(189, 210),
      mintBud(182, 121), violetBud(245, 210), violetBud(263, 118),
    ], [], [gate(28, 408, 364, 12)]),
    bed('bascule-bridge', 'Klappbrücke', 2, [amber], [
      risingMirror(136, 233), relay(209, 253), amberBud(276, 271),
      amberBud(270, 365), amberBud(303, 155), amberBud(236, 78),
    ], [wall(195, 136, 74, 16)], [gate(248, 312, 51, 12)]),
    bed('delta-gate', 'Deltator', 3, [mint], [
      relay(219, 405), amberRing(229, 294), amberBud(241, 163),
      amberBud(152, 137), amberBud(216, 87), amberRing(288, 367),
      amberBud(362, 231), amberBud(360, 141), mintBud(83, 277),
    ], [], [gate(162, 226, 146, 12)]),
  ]),
];

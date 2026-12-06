import {
  bed, visit, mint, amber, violet, mintBud, amberBud, violetBud,
  mintRing, amberRing, violetRing, risingMirror, fallingMirror, relay, gate, wall,
} from './bed.js';

export const UPPER_GARDENS = [
  ...visit(0, 'coils', [
    bed('fern-scroll', 'Farnrolle', 3, [amber], [
      fallingMirror(239, 345), fallingMirror(83, 373), amberBud(130, 109),
      amberBud(157, 173), amberBud(349, 281), amberBud(287, 202),
      amberBud(241, 297), violetRing(166, 391), violetBud(84, 173),
      violetBud(64, 90),
    ], [wall(133, 224, 52, 13), wall(250, 249, 50, 12)]),
    bed('helical-stair', 'Wendelsteg', 3, [amber, violet], [
      risingMirror(179, 282), risingMirror(314, 301), mintRing(305, 232),
      mintBud(295, 160), mintBud(300, 67), amberBud(55, 296),
      amberBud(141, 232), violetBud(230, 138),
    ], [wall(66, 391, 44, 18), wall(140, 391, 48, 18)]),
    bed('tendril-eye', 'Rankenauge', 4, [violet], [
      risingMirror(185, 219), risingMirror(343, 233), violetBud(331, 90),
      violetBud(300, 155), violetBud(249, 54), violetBud(146, 299),
      amberRing(116, 199), amberBud(85, 98), violetBud(61, 154),
    ], [wall(216, 204, 102, 13)]),
    bed('bramble-bow', 'Brombeerbogen', 4, [mint], [
      violetRing(166, 433), risingMirror(126, 364), violetBud(251, 437),
      violetBud(246, 339), mintBud(169, 229), mintBud(249, 221),
      mintBud(270, 96), mintBud(354, 115),
    ], [wall(202, 173, 14, 102), wall(282, 220, 68, 15)]),
    bed('snail-shell', 'Schneckenhaus', 3, [amber, violet], [
      risingMirror(159, 318), risingMirror(325, 363), mintRing(305, 290),
      mintBud(285, 213), mintBud(199, 240), mintBud(126, 263),
      amberBud(235, 295), violetBud(258, 98),
    ]),
    bed('honeysuckle', 'Geißblatt', 3, [violet], [
      fallingMirror(228, 252), fallingMirror(97, 261), violetBud(109, 86),
      violetBud(159, 130), risingMirror(177, 351), mintRing(250, 366),
      mintBud(320, 381), mintBud(344, 294), violetBud(360, 206),
    ], [wall(111, 176, 75, 13)]),
    bed('spindle-tree', 'Spindelbaum', 4, [amber], [
      risingMirror(135, 283), risingMirror(242, 319), mintRing(212, 229),
      mintBud(181, 135), mintBud(249, 119), amberBud(283, 329),
      violetRing(315, 250), violetBud(347, 170), mintRing(118, 379),
      mintBud(62, 300),
    ]),
    bed('spiral-hedge', 'Spiralhecke', 4, [amber], [
      risingMirror(206, 227), risingMirror(327, 229), amberBud(325, 71),
      amberBud(301, 147), amberBud(80, 205), amberBud(150, 224),
      violetRing(254, 436), violetBud(343, 289), violetBud(364, 370),
    ], [wall(268, 199, 43, 13), wall(108, 170, 14, 87)]),
    bed('nautilus', 'Nautilus', 4, [amber, violet], [
      risingMirror(201, 259), risingMirror(339, 264), violetBud(333, 102),
      violetBud(265, 66), violetBud(261, 129), amberBud(162, 357),
      violetBud(95, 148), amberBud(81, 91), amberBud(178, 75),
    ], [wall(231, 176, 99, 13), wall(151, 179, 69, 11)]),
  ]),
  ...visit(1, 'theatre', [
    bed('curtain-rise', 'Vorhang auf', 4, [mint, amber], [
      mintBud(277, 309), amberBud(352, 84), risingMirror(196, 266),
      amberBud(347, 275), amberBud(342, 367), violetRing(161, 402),
      violetBud(99, 268), violetBud(114, 331),
    ], [wall(251, 405, 76, 13)]),
    bed('backstage-pass', 'Kulissenweg', 4, [amber, violet], [
      violetBud(228, 271), mintRing(236, 171), mintBud(243, 70),
      mintRing(270, 387), fallingMirror(325, 276), mintBud(73, 401),
      mintBud(152, 411), amberBud(95, 114), amberBud(139, 162),
    ], [wall(37, 201, 62, 18), wall(141, 201, 47, 18)]),
    bed('shadow-choir', 'Schattenchor', 5, [amber, violet], [
      violetBud(229, 265), amberBud(244, 82), amberBud(79, 158),
      amberBud(151, 166), amberBud(342, 174), amberBud(359, 244),
    ], [wall(108, 114, 14, 102)]),
    bed('rehearsal-stage', 'Probebühne', 4, [violet], [
      violetBud(302, 286), amberRing(334, 209), amberBud(366, 131),
      fallingMirror(244, 212), fallingMirror(80, 231), violetBud(94, 107),
      violetBud(165, 176), mintRing(159, 412), mintBud(104, 307),
    ], [wall(110, 231, 83, 13)]),
    bed('masquerade', 'Maskenspiel', 4, [amber, violet], [
      amberBud(177, 315), violetBud(137, 79), risingMirror(115, 294),
      mintRing(235, 348), mintBud(351, 399), mintBud(252, 430),
      violetBud(339, 200), violetBud(270, 155),
    ], [wall(227, 212, 66, 14)]),
    bed('postlude', 'Nachspiel', 4, [mint, amber], [
      mintBud(219, 367), violetRing(225, 274), violetBud(231, 181),
      amberRing(167, 393), violetRing(124, 279), violetBud(71, 138),
      violetBud(119, 83), amberBud(181, 309), amberBud(93, 363),
    ]),
    bed('footlights', 'Rampenlicht', 4, [violet, mint], [
      violetBud(284, 271), mintBud(345, 77), amberRing(209, 378),
      risingMirror(208, 258), amberBud(341, 259), amberBud(340, 366),
      violetBud(117, 86), violetBud(217, 76),
    ], [wall(49, 196, 61, 19), wall(172, 196, 38, 19)]),
    bed('behind-the-flats', 'Hinterbühne', 5, [amber], [
      amberBud(217, 318), mintRing(221, 216), mintBud(225, 113),
      amberBud(90, 124), amberBud(166, 130), amberBud(302, 187),
      amberBud(367, 230),
    ], [wall(121, 102, 14, 66), wall(271, 333, 76, 14)]),
    bed('double-casting', 'Doppelbesetzung', 5, [amber, violet], [
      violetBud(222, 322), amberBud(237, 75), amberBud(158, 280),
      mintRing(136, 183), mintBud(113, 85), fallingMirror(277, 257),
      violetBud(66, 313), violetBud(86, 213),
    ], [wall(76, 353, 89, 13)]),
  ]),
  ...visit(2, 'weirs', [
    bed('weir-crest', 'Wehrkrone', 4, [mint, amber], [
      relay(230, 429), amberBud(278, 243), amberBud(306, 159),
      amberBud(368, 271), mintBud(156, 322), violetRing(136, 252),
      violetBud(116, 182), violetRing(151, 415), violetBud(81, 305),
    ], [], [gate(259, 195, 67, 12)]),
    bed('night-ferry', 'Nachtfähre', 3, [mint], [
      relay(94, 458), risingMirror(187, 289), risingMirror(321, 303),
      mintBud(299, 90), mintBud(282, 152), mintBud(87, 228),
    ], [wall(254, 194, 43, 13)], [gate(28, 402, 364, 12)]),
    bed('river-islets', 'Flussinseln', 4, [amber], [
      relay(171, 397), amberBud(81, 138), amberBud(111, 69),
      amberBud(256, 234), amberBud(354, 234), mintRing(172, 314),
      mintBud(144, 167), mintBud(167, 67),
    ], [wall(298, 194, 14, 80)], [gate(61, 206, 88, 12)]),
    bed('dam-crown', 'Dammkrone', 3, [amber, violet], [
      relay(236, 392), violetBud(297, 120), violetBud(324, 221),
      violetBud(321, 304), violetBud(308, 382), fallingMirror(213, 207),
      violetBud(90, 208), violetBud(70, 291), amberBud(159, 288),
    ], [wall(84, 343, 80, 13)], [gate(272, 165, 79, 12)]),
    bed('gauge-house', 'Pegelwerk', 4, [violet], [
      fallingMirror(210, 227), relay(140, 227), violetBud(76, 227),
      violetBud(123, 142), violetBud(261, 315), mintRing(290, 207),
      mintBud(319, 98), violetBud(356, 186),
    ], [], [gate(70, 179, 61, 12)]),
    bed('deep-culvert', 'Tiefer Siel', 4, [amber, violet], [
      relay(340, 462), violetBud(249, 328), amberBud(283, 174),
      mintRing(295, 294), mintBud(339, 183), mintBud(349, 103),
    ], [], [gate(28, 405, 364, 12)]),
    bed('reed-filter', 'Schilffilter', 3, [mint, amber], [
      relay(242, 429), amberBud(316, 243), amberBud(247, 163),
      amberBud(322, 332), risingMirror(105, 268), violetRing(235, 325),
      violetBud(360, 380), violetBud(305, 428), mintBud(192, 127),
      mintBud(119, 106),
    ], [wall(99, 186, 77, 13)], [gate(257, 197, 50, 12)]),
    bed('fish-ladder', 'Fischtreppe', 4, [amber], [
      relay(227, 398), fallingMirror(243, 297), amberBud(134, 314),
      amberBud(83, 221), amberBud(98, 99), amberBud(186, 104),
      violetRing(136, 410), violetBud(59, 308), violetBud(78, 381),
    ], [wall(135, 66, 14, 71)], [gate(72, 262, 75, 12)]),
    bed('high-water', 'Hochwasser', 4, [amber, violet], [
      relay(236, 399), mintRing(264, 282), mintBud(297, 143),
      mintBud(216, 107), violetBud(135, 319), amberBud(81, 182),
      violetBud(218, 182), violetBud(144, 119),
    ], [wall(136, 216, 49, 16)], [gate(228, 210, 106, 12)]),
  ]),
  ...visit(0, 'pigments', [
    bed('mallow-kitchen', 'Malvenküche', 4, [violet], [
      amberRing(248, 412), mintRing(287, 315), mintBud(334, 197),
      mintBud(369, 285), violetBud(205, 319), mintRing(202, 199),
      mintBud(199, 79), mintRing(137, 389), mintBud(87, 307),
      mintBud(89, 222),
    ]),
    bed('indigo-yard', 'Indigohof', 4, [violet], [
      mintRing(202, 355), risingMirror(194, 214), mintBud(348, 222),
      mintBud(276, 234), violetBud(270, 151), violetBud(346, 150),
      mintRing(174, 422), mintBud(111, 268), mintBud(144, 201),
    ], [wall(301, 101, 14, 105)]),
    bed('madder-root', 'Krappwurzel', 4, [amber, violet], [
      risingMirror(174, 222), mintRing(256, 232), mintBud(335, 242),
      mintBud(321, 177), violetBud(267, 296), amberBud(327, 75),
      violetBud(54, 147), violetBud(116, 126),
    ], [wall(107, 186, 47, 17)]),
    bed('silk-road', 'Seidenstraße', 4, [amber, violet], [
      risingMirror(189, 290), risingMirror(292, 300), mintRing(282, 193),
      mintBud(271, 81), mintBud(179, 56), violetBud(120, 278),
      mintRing(90, 201), mintBud(60, 124), amberBud(350, 306),
      amberBud(321, 365),
    ]),
    bed('ochre-pit', 'Ockergrube', 4, [amber], [
      violetRing(224, 410), mintRing(238, 312), mintBud(255, 192),
      mintBud(227, 122), amberBud(85, 163), amberBud(167, 152),
      fallingMirror(307, 317), amberBud(103, 421),
    ], [wall(119, 105, 14, 115), wall(135, 463, 40, 13)]),
    bed('colour-fan', 'Farbfächer', 5, [violet], [
      violetBud(204, 303), mintRing(202, 232), mintBud(200, 161),
      fallingMirror(301, 327), mintRing(238, 359), mintBud(177, 389),
      mintBud(136, 298), mintRing(121, 244), mintBud(68, 89),
      mintBud(69, 166), violetBud(67, 308),
    ]),
    bed('spool-hall', 'Spulenhalle', 5, [violet, mint], [
      amberRing(218, 420), fallingMirror(225, 338), amberBud(76, 351),
      amberBud(60, 426), violetBud(144, 307), mintBud(69, 81),
      amberRing(311, 299), amberBud(365, 187), amberBud(294, 169),
      mintBud(59, 227),
    ]),
    bed('twisting-mill', 'Zwirnerei', 4, [mint, amber], [
      risingMirror(205, 210), risingMirror(312, 212), violetRing(311, 152),
      violetBud(310, 90), violetBud(228, 135), mintBud(76, 176),
      mintBud(148, 191), amberBud(267, 302), amberBud(361, 264),
    ], [wall(105, 141, 14, 80), wall(299, 313, 63, 17)]),
    bed('master-dyer', 'Färbermeister', 5, [amber, violet], [
      amberBud(213, 362), mintRing(215, 270), mintBud(217, 177),
      violetBud(145, 258), amberBud(103, 98), violetRing(254, 406),
      mintRing(297, 303), mintBud(351, 178), mintBud(324, 253),
    ]),
  ]),
  ...visit(1, 'lanterns', [
    bed('wick-change', 'Dochtwechsel', 4, [amber], [
      relay(225, 401), fallingMirror(238, 303), amberBud(133, 317),
      amberBud(165, 396), amberBud(304, 302), mintRing(334, 237),
      mintBud(364, 171), mintRing(148, 224), mintBud(116, 77),
      mintBud(173, 116),
    ], [], [gate(117, 351, 65, 12)]),
    bed('beacon-buoy', 'Leuchtboje', 4, [mint, amber], [
      fallingMirror(258, 264), relay(160, 283), mintBud(70, 301),
      mintBud(61, 395), amberBud(162, 351), mintBud(106, 167),
      amberBud(216, 102), amberBud(151, 114),
    ], [wall(128, 205, 74, 16)], [gate(38, 342, 56, 12)]),
    bed('lantern-walk', 'Laternenzug', 3, [violet, mint], [
      amberRing(205, 386), relay(200, 272), amberBud(194, 115),
      amberBud(277, 159), risingMirror(85, 282), risingMirror(276, 388),
      violetBud(108, 84), violetBud(110, 160), mintBud(299, 97),
      mintBud(363, 131),
    ], [wall(106, 214, 54, 13)], [gate(151, 187, 92, 12)]),
    bed('glowworms', 'Glühwürmchen', 3, [amber], [
      relay(176, 393), amberBud(95, 123), amberBud(75, 203),
      amberBud(173, 120), risingMirror(209, 270), risingMirror(339, 271),
      violetRing(339, 183), violetBud(338, 91), violetBud(282, 159),
      violetRing(131, 346), violetBud(90, 263),
    ], [], [gate(57, 157, 56, 12)]),
    bed('oil-chamber', 'Ölkammer', 4, [violet], [
      relay(183, 388), amberRing(154, 260), amberBud(119, 108),
      amberBud(50, 161), violetBud(209, 112), violetBud(299, 110),
      risingMirror(90, 273), violetBud(290, 375), violetBud(326, 298),
    ], [wall(247, 64, 14, 116), wall(236, 424, 44, 13)], [gate(98, 182, 77, 12)]),
    bed('storm-lamp', 'Sturmlampe', 4, [violet], [
      relay(263, 369), fallingMirror(312, 241), violetBud(88, 327),
      violetBud(55, 236), amberRing(185, 379), mintRing(160, 250),
      mintBud(130, 92), mintBud(88, 152), violetBud(229, 309),
      mintRing(238, 225), mintBud(246, 140),
    ], [], [gate(33, 276, 78, 12)]),
    bed('watch-fire', 'Wachtfeuer', 4, [amber, violet], [
      risingMirror(161, 239), relay(242, 254), violetBud(316, 267),
      violetBud(332, 171), amberBud(245, 101), amberBud(325, 88),
      mintRing(292, 397), mintBud(356, 309), mintBud(346, 371),
    ], [wall(278, 63, 14, 66)], [gate(296, 213, 57, 12)]),
    bed('glass-lanterns', 'Glaslaternen', 5, [violet, mint], [
      relay(198, 383), mintBud(169, 90), mintBud(101, 91),
      violetBud(246, 339), mintBud(284, 155), risingMirror(112, 236),
      amberRing(222, 276), amberBud(328, 314), amberBud(291, 394),
      violetBud(317, 241),
    ], [], [gate(108, 167, 138, 12)]),
    bed('lighthouses', 'Leuchttürme', 5, [amber, violet], [
      mintRing(258, 392), relay(303, 284), mintBud(365, 134),
      mintBud(294, 107), violetBud(162, 348), mintRing(135, 258),
      mintBud(107, 167), amberBud(208, 308), violetBud(207, 163),
    ], [], [gate(291, 203, 91, 12)]),
  ]),
  ...visit(2, 'equinox', [
    bed('dawn-ferry', 'Morgenfähre', 4, [amber, violet], [
      relay(211, 387), amberBud(212, 105), amberBud(225, 194),
      amberBud(194, 272), fallingMirror(273, 274), fallingMirror(80, 326),
      violetBud(141, 99), violetBud(149, 174), mintRing(123, 286),
      mintBud(57, 119), violetBud(359, 314),
    ], [wall(138, 222, 44, 13)], [gate(176, 144, 87, 12)]),
    bed('sky-hinge', 'Himmelsscharnier', 5, [amber, violet], [
      risingMirror(141, 354), relay(231, 395), amberBud(314, 432),
      amberBud(343, 352), violetBud(192, 120), violetBud(274, 118),
      violetBud(282, 324), mintRing(313, 246), mintBud(343, 168),
    ], [wall(226, 88, 14, 73)], [gate(287, 386, 84, 12)]),
    bed('solar-wreath', 'Strahlenkranz', 5, [amber, violet], [
      mintRing(245, 392), relay(278, 283), mintBud(324, 133),
      mintBud(291, 55), violetBud(202, 303), amberBud(194, 106),
      risingMirror(104, 260), violetBud(357, 368), violetBud(320, 425),
      violetBud(172, 184),
    ], [wall(236, 464, 52, 13)], [gate(236, 202, 134, 12)]),
    bed('glass-arcade', 'Wandelhalle', 4, [violet, mint], [
      relay(195, 377), risingMirror(182, 256), mintBud(282, 267),
      mintBud(261, 177), violetBud(119, 244), amberRing(91, 163),
      amberBud(63, 82), mintRing(257, 413), amberRing(305, 317),
      amberBud(363, 200), amberBud(337, 265),
    ], [], [gate(243, 216, 59, 12)]),
    bed('garden-plan', 'Gartenplan', 5, [mint, amber], [
      relay(163, 406), violetRing(113, 298), violetBud(53, 169),
      violetBud(57, 89), mintBud(213, 192), mintBud(289, 186),
      mintBud(108, 128), mintBud(167, 104), amberBud(237, 291),
    ], [wall(244, 148, 14, 73), wall(148, 151, 48, 11)], [gate(37, 231, 90, 12)]),
    bed('coronation-walk', 'Krönungsweg', 5, [violet, mint], [
      relay(234, 398), mintBud(290, 140), mintBud(349, 83),
      risingMirror(95, 238), risingMirror(214, 289), amberRing(189, 231),
      amberBud(163, 170), violetBud(275, 350), amberRing(309, 268),
      amberBud(342, 186), mintBud(365, 275),
    ], [], [gate(228, 208, 95, 12)]),
    bed('key-ring', 'Schlüsselbund', 5, [amber, violet], [
      relay(73, 460), amberBud(236, 324), violetBud(257, 174),
      amberBud(246, 115), amberBud(332, 105),
    ], [wall(282, 61, 14, 95)], [gate(28, 409, 364, 12)]),
    bed('solar-braid', 'Sonnengeflecht', 5, [violet, mint], [
      relay(255, 381), mintBud(360, 84), mintBud(332, 176),
      mintBud(340, 284), mintBud(153, 271), amberRing(132, 186),
      amberBud(111, 100), violetBud(142, 336), mintBud(53, 109),
    ], [], [gate(306, 124, 81, 12)]),
    bed('equinox', 'Tagundnachtgleiche', 5, [violet], [
      fallingMirror(320, 278), relay(190, 340), amberBud(70, 398),
      amberBud(85, 292), violetBud(208, 234), amberRing(208, 154),
      amberBud(207, 73), violetBud(89, 113), violetBud(161, 122), amberRing(252, 310),
    ], [wall(118, 66, 14, 98)], [gate(47, 339, 62, 12)]),
  ]),
];

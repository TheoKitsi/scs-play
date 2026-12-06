import {
  bed, visit, mint, amber, violet, mintBud, amberBud, violetBud,
  mintRing, amberRing, violetRing, risingMirror, fallingMirror, relay, gate, wall,
} from './bed.js';

export const TERRACE_GARDENS = [
  ...visit(0, 'masonry', [
    bed('arrow-slit', 'Schießscharte', 2, [mint, amber], [
      amberBud(142, 233), amberBud(57, 169), amberBud(217, 250),
      amberBud(78, 85), mintBud(160, 164), mintBud(221, 80),
    ], [wall(79, 357, 69, 17), wall(198, 357, 56, 17), wall(189, 185, 58, 14)]),
    bed('shear-wall', 'Scherwand', 3, [amber], [
      amberBud(134, 116), amberBud(222, 138), amberBud(337, 155),
      amberBud(320, 224),
    ], [wall(171, 78, 14, 98), wall(227, 264, 52, 18), wall(317, 264, 49, 18)]),
    bed('moss-niche', 'Moosnische', 3, [amber, violet], [
      amberBud(260, 234), amberBud(352, 272), amberBud(187, 185),
      amberBud(289, 310), violetBud(152, 322), mintRing(121, 222),
      mintBud(89, 121),
    ], [wall(256, 367, 77, 16)]),
    bed('slant-window', 'Schrägfenster', 2, [amber, violet], [
      violetBud(161, 111), violetBud(180, 180), fallingMirror(244, 325),
      amberBud(122, 348), amberBud(55, 364),
    ], [wall(49, 234, 99, 16), wall(204, 234, 66, 16), wall(86, 411, 91, 13)]),
    bed('slate-quarry', 'Schieferbruch', 4, [violet], [
      violetBud(176, 99), violetBud(248, 105), amberRing(140, 292),
      amberBud(80, 108), amberBud(54, 171), violetBud(304, 223),
    ], [wall(205, 74, 14, 67)]),
    bed('battlement-bed', 'Zinnenbeet', 4, [amber, violet], [
      amberBud(66, 245), amberBud(126, 193), amberBud(61, 143),
      amberBud(301, 270), violetBud(364, 104), mintRing(215, 299),
      mintBud(218, 141),
    ], [wall(106, 245, 68, 13)]),
    bed('through-the-arch', 'Durchblick', 2, [mint], [
      mintBud(121, 91), mintBud(217, 135), mintBud(270, 72),
      fallingMirror(276, 349), violetRing(215, 375), violetBud(156, 399),
      violetBud(93, 422),
    ], [wall(65, 229, 67, 21), wall(168, 229, 101, 21)]),
    bed('folded-stone', 'Steinfalte', 3, [amber], [
      amberBud(81, 112), amberBud(152, 80), risingMirror(183, 215),
      risingMirror(315, 227), amberBud(302, 88), amberBud(262, 149),
      amberBud(303, 292),
    ], [wall(139, 166, 49, 12), wall(235, 200, 63, 13)]),
    bed('wall-crowns', 'Mauerkronen', 5, [amber, violet], [
      violetBud(156, 196), violetBud(228, 189), amberBud(279, 339),
      mintRing(312, 258), mintBud(345, 177), amberBud(73, 133),
    ], [wall(185, 136, 14, 96)]),
  ]),
  ...visit(1, 'periscopes', [
    bed('offset-light', 'Lichtversatz', 2, [mint], [
      risingMirror(193, 272), risingMirror(344, 283), mintBud(333, 132),
      mintBud(333, 210), amberRing(135, 276), amberBud(74, 86),
    ], [wall(272, 256, 62, 13)]),
    bed('hollow-gallery', 'Hohlspiegelgang', 2, [mint], [
      risingMirror(191, 279), risingMirror(309, 289), mintBud(294, 104),
      mintBud(213, 74), mintBud(176, 160), mintBud(121, 280),
      mintBud(60, 303),
    ], [wall(161, 211, 131, 13), wall(73, 364, 63, 16)]),
    bed('glass-elbow', 'Gläserner Kniebogen', 2, [mint], [
      fallingMirror(233, 305), fallingMirror(93, 321), violetRing(107, 197),
      violetBud(122, 68), violetBud(164, 128), mintBud(339, 296),
      mintBud(361, 376),
    ]),
    bed('double-elbow', 'Doppelknick', 3, [violet], [
      fallingMirror(228, 249), fallingMirror(121, 256), violetBud(134, 74),
      violetBud(177, 124), violetBud(275, 356), mintRing(318, 256),
      mintBud(361, 155),
    ], [wall(132, 178, 69, 13)]),
    bed('peacock-plume', 'Pfauenfeder', 2, [amber], [
      fallingMirror(228, 211), fallingMirror(109, 218), mintRing(113, 148),
      mintBud(118, 76), mintBud(202, 108), mintBud(290, 68),
      violetRing(174, 413), violetBud(134, 310), violetBud(126, 374),
    ]),
    bed('chamber-stair', 'Kammertreppe', 3, [amber, violet], [
      fallingMirror(327, 284), fallingMirror(145, 379), violetBud(300, 83),
      violetBud(315, 145), amberBud(118, 131), amberBud(196, 129),
    ], [wall(258, 186, 65, 13), wall(150, 81, 14, 101)]),
    bed('swan-neck', 'Schwanenhals', 2, [violet], [
      risingMirror(144, 271), risingMirror(333, 324), violetBud(281, 138),
      violetBud(233, 195), amberRing(220, 428), fallingMirror(230, 355),
      amberBud(127, 368), amberBud(61, 409),
    ], [wall(210, 235, 72, 13)]),
    bed('the-lantern', 'Die Laterne', 3, [violet, mint], [
      risingMirror(198, 213), risingMirror(310, 218), amberRing(308, 153),
      amberBud(305, 86), amberBud(204, 100), violetBud(172, 347),
      mintBud(134, 185),
    ]),
    bed('bent-wick', 'Knicklicht', 3, [amber], [
      fallingMirror(241, 336), fallingMirror(119, 358), amberBud(168, 88),
      amberBud(234, 82), amberBud(187, 169), mintRing(111, 231),
      mintBud(60, 88), mintBud(98, 172), amberBud(359, 276),
      amberBud(309, 216),
    ], [wall(161, 218, 85, 13)]),
  ]),
  ...visit(2, 'channels', [
    bed('watermark', 'Wasserzeichen', 2, [violet], [
      mintRing(224, 373), relay(237, 246), mintBud(255, 72),
      mintBud(321, 64), fallingMirror(332, 249), violetBud(89, 363),
      violetBud(108, 292),
    ], [wall(112, 415, 74, 13)], [gate(185, 152, 125, 12)]),
    bed('colour-gauge', 'Farbpegel', 3, [violet], [
      relay(194, 397), amberRing(177, 279), amberBud(156, 138),
      amberBud(124, 67), amberBud(74, 164), violetBud(273, 338),
      amberRing(305, 253), amberBud(336, 168),
    ], [], [gate(116, 206, 100, 12)]),
    bed('copper-weir', 'Kupferwehr', 2, [violet], [
      relay(164, 426), violetBud(58, 236), violetBud(78, 148),
      violetBud(165, 102), risingMirror(183, 287), amberRing(257, 296),
      amberBud(328, 305), amberBud(268, 384),
    ], [], [gate(41, 186, 55, 12)]),
    bed('intake', 'Zulauf', 2, [mint], [
      relay(229, 396), mintBud(274, 136), mintBud(217, 107),
      amberRing(161, 410), violetRing(113, 311), violetBud(53, 191),
      violetBud(142, 170),
    ], [], [gate(192, 204, 141, 12)]),
    bed('twin-sluice', 'Doppelschütz', 3, [violet], [
      mintRing(199, 413), relay(189, 325), mintBud(175, 203),
      mintBud(73, 181), violetBud(262, 236), violetBud(346, 223),
    ], [wall(297, 173, 14, 117)], [gate(123, 259, 116, 12)]),
    bed('bell-clapper', 'Klöppel', 3, [amber], [
      relay(207, 376), risingMirror(205, 254), amberBud(358, 257),
      amberBud(368, 152), violetRing(147, 383), violetBud(77, 243),
      violetBud(148, 250), amberBud(118, 186),
    ], [], [gate(305, 199, 87, 12)]),
    bed('return-flow', 'Rücklauf', 2, [amber], [
      relay(163, 417), mintRing(113, 320), mintBud(54, 204),
      mintBud(130, 224), risingMirror(206, 222), risingMirror(326, 224),
      amberBud(324, 70), amberBud(311, 150),
    ], [wall(273, 189, 47, 13)], [gate(46, 260, 75, 12)]),
    bed('switch-tongue', 'Schaltzunge', 3, [violet, mint], [
      risingMirror(190, 284), relay(269, 291), mintBud(342, 298),
      mintBud(347, 193), mintBud(246, 168), violetBud(121, 297),
      mintBud(66, 167),
    ], [], [gate(314, 240, 62, 12)]),
    bed('mixing-pool', 'Mischbecken', 4, [mint], [
      violetRing(174, 412), relay(141, 322), violetBud(95, 198),
      violetBud(66, 94), mintBud(262, 295), amberRing(290, 185),
      amberBud(317, 74), amberRing(195, 344), amberBud(171, 76),
    ], [], [gate(63, 255, 107, 12)]),
  ]),
  ...visit(0, 'grafts', [
    bed('espalier', 'Spalier', 4, [amber, violet], [
      violetBud(106, 163), violetBud(188, 158), amberBud(238, 118),
      amberBud(303, 97), amberBud(365, 173), violetBud(271, 261),
    ], [wall(140, 126, 14, 77), wall(245, 188, 75, 12)]),
    bed('graft-joint', 'Pfropfstelle', 5, [amber], [
      amberBud(244, 99), amberBud(340, 96), amberBud(160, 322),
      mintRing(143, 257), mintBud(125, 192), mintRing(284, 375),
      mintBud(360, 236),
    ], [wall(285, 65, 14, 84)]),
    bed('dry-stone', 'Trockenmauer', 3, [amber], [
      amberBud(158, 77), amberBud(95, 70), amberBud(246, 118),
      amberBud(161, 308), amberBud(62, 270), risingMirror(121, 273),
      amberBud(353, 361), amberBud(349, 285),
    ], [wall(76, 137, 73, 16), wall(115, 358, 34, 18), wall(197, 358, 53, 18), wall(251, 410, 74, 13)]),
    bed('bark-seam', 'Rindennaht', 3, [mint], [
      mintBud(134, 147), mintBud(230, 150), fallingMirror(310, 217),
      amberRing(190, 258), amberBud(74, 298), amberBud(117, 233),
    ], [wall(175, 96, 14, 99)]),
    bed('trunk-fork', 'Stammgabel', 4, [violet, mint], [
      violetBud(196, 341), mintBud(178, 120), violetBud(312, 198),
      violetBud(225, 197), mintBud(355, 143), mintBud(298, 99),
    ], [wall(195, 279, 52, 12)]),
    bed('breaking-stone', 'Brechstein', 3, [amber], [
      amberBud(75, 199), amberBud(145, 210), risingMirror(207, 213),
      risingMirror(332, 214), amberBud(331, 89), amberBud(287, 151),
    ], [wall(103, 156, 14, 101), wall(257, 198, 63, 13)]),
    bed('cuttings', 'Stecklinge', 4, [amber], [
      amberBud(349, 115), amberBud(279, 100), amberBud(329, 201),
      amberBud(184, 310), mintRing(172, 223), mintBud(160, 135),
      mintRing(229, 373), mintBud(243, 280), mintBud(346, 308),
    ], [wall(239, 194, 48, 12)]),
    bed('boxwood-window', 'Buchsfenster', 3, [amber, violet], [
      amberBud(250, 238), amberBud(163, 219), amberBud(290, 173),
      mintRing(154, 405), risingMirror(102, 310), mintBud(296, 416),
      mintBud(340, 364), violetBud(264, 98), violetBud(351, 127),
    ], [wall(173, 306, 48, 19), wall(259, 306, 65, 19)]),
    bed('rootstock', 'Wurzelstock', 5, [mint, amber], [
      amberBud(139, 241), amberBud(229, 236), mintBud(274, 292),
      amberBud(331, 100), violetRing(119, 297), violetBud(63, 167),
      violetBud(78, 258),
    ], [wall(177, 201, 14, 89)]),
  ]),
  ...visit(1, 'drawbridges', [
    bed('tilting-pier', 'Wippsteg', 3, [mint, amber], [
      fallingMirror(270, 213), relay(161, 235), mintBud(61, 256),
      mintBud(73, 167), violetRing(220, 269), violetBud(226, 116),
      violetBud(292, 165), amberBud(366, 298),
    ], [], [gate(36, 206, 63, 12)]),
    bed('catch-hook', 'Fanghaken', 3, [mint, amber], [
      relay(190, 389), risingMirror(172, 279), amberBud(334, 306),
      amberBud(314, 388), amberBud(253, 426), mintBud(305, 248),
      violetRing(337, 161), violetBud(368, 74),
    ], [], [gate(283, 341, 82, 12)]),
    bed('bell-pull', 'Glockenzug', 2, [amber], [
      risingMirror(162, 257), relay(264, 277), amberBud(359, 295),
      amberBud(337, 390), amberBud(357, 204), amberBud(75, 245),
      amberBud(97, 144),
    ], [wall(28, 332, 78, 15), wall(134, 332, 36, 15)], [gate(318, 337, 61, 12)]),
    bed('silver-shutter', 'Spiegelklappe', 2, [amber], [
      relay(188, 429), risingMirror(168, 356), amberBud(356, 408),
      amberBud(365, 321), fallingMirror(286, 247), mintRing(178, 279),
      mintBud(74, 309), mintBud(54, 230),
    ], [], [gate(334, 359, 55, 12)]),
    bed('counterweight', 'Gegengewicht', 3, [violet, mint], [
      fallingMirror(292, 309), relay(211, 342), mintBud(136, 373),
      mintBud(95, 280), violetBud(154, 236), violetBud(244, 226),
    ], [wall(192, 185, 14, 102)], [gate(75, 321, 83, 12)]),
    bed('guide-vanes', 'Leitwerk', 3, [mint], [
      relay(175, 362), risingMirror(142, 227), mintBud(311, 268),
      mintBud(308, 163), amberRing(223, 409), violetRing(235, 310),
      violetBud(251, 189), violetBud(212, 110), mintBud(61, 206),
    ], [], [gate(271, 210, 79, 12)]),
    bed('turnstile', 'Drehkreuz', 4, [amber, violet], [
      risingMirror(89, 343), relay(145, 384), amberBud(197, 422),
      amberBud(244, 343), violetBud(158, 325), amberBud(101, 126),
      mintRing(166, 240), mintBud(140, 83),
    ], [], [gate(185, 377, 72, 12)]),
    bed('trestle-arch', 'Gerüstbogen', 3, [amber, violet], [
      relay(168, 435), amberBud(70, 266), amberBud(83, 174),
      amberBud(107, 78), risingMirror(203, 299), risingMirror(314, 303),
      violetBud(307, 85), violetBud(259, 141), violetBud(280, 269),
      violetBud(355, 312),
    ], [wall(232, 191, 70, 13)], [gate(52, 214, 51, 12)]),
    bed('swing-arm', 'Schwenkarm', 4, [amber, violet], [
      relay(248, 396), fallingMirror(283, 292), amberBud(67, 365),
      amberBud(88, 272), amberBud(139, 348), violetBud(159, 287),
      mintRing(142, 213), mintBud(125, 139), amberBud(232, 133),
      amberBud(296, 102),
    ], [wall(251, 198, 49, 12)], [gate(37, 313, 82, 12)]),
  ]),
  ...visit(2, 'glassworks', [
    bed('quartz-kiln', 'Quarzofen', 3, [violet], [
      amberRing(179, 383), mintRing(148, 259), mintBud(110, 106),
      mintBud(178, 90), violetBud(292, 123), violetBud(356, 117),
      amberRing(293, 383), amberBud(364, 277),
    ], [wall(283, 211, 75, 13)]),
    bed('inclusion', 'Einschluss', 4, [mint], [
      mintBud(251, 354), amberRing(273, 271), amberBud(295, 188),
      amberRing(203, 419), risingMirror(197, 336), amberBud(314, 345),
      amberBud(316, 415), mintBud(63, 212),
    ]),
    bed('lead-came', 'Bleifassung', 3, [amber], [
      mintRing(215, 382), violetRing(221, 257), violetBud(227, 103),
      violetBud(329, 68), violetBud(314, 136), amberBud(76, 126),
      amberBud(150, 139),
    ], [wall(106, 98, 14, 73)]),
    bed('casting-channel', 'Gussrinne', 4, [amber], [
      mintRing(185, 403), relay(161, 305), mintBud(128, 170),
      mintBud(76, 118), amberBud(272, 333), mintRing(317, 207),
      mintBud(362, 81), amberBud(216, 84), amberBud(281, 144),
    ], [], [gate(92, 232, 102, 12)]),
    bed('bottle-green', 'Flaschengrün', 2, [amber], [
      violetRing(258, 383), mintRing(307, 259), mintBud(366, 106),
      mintBud(312, 69), fallingMirror(232, 265), fallingMirror(91, 278),
      amberBud(109, 75), amberBud(165, 144),
    ], [wall(113, 180, 76, 13)]),
    bed('prism-goblet', 'Prismenkelch', 4, [violet, mint], [
      violetBud(253, 312), amberRing(268, 244), amberBud(283, 175),
      risingMirror(169, 363), amberRing(263, 390), amberBud(353, 415),
      amberBud(313, 337), amberBud(368, 341), mintBud(250, 108),
      mintBud(155, 87),
    ], [wall(132, 200, 76, 16)]),
    bed('kiln-door', 'Ofentür', 3, [violet], [
      relay(191, 385), amberRing(171, 254), amberBud(147, 98),
      amberBud(67, 71), amberRing(251, 392), mintRing(292, 276),
      mintBud(343, 133), mintBud(304, 63), violetBud(108, 231),
    ], [], [gate(100, 173, 118, 12)]),
    bed('cased-glass', 'Überfangglas', 4, [amber, violet], [
      violetRing(193, 385), mintRing(177, 262), mintBud(156, 112),
      mintBud(134, 174), violetBud(127, 300), amberBud(59, 130),
      mintRing(237, 307), mintBud(269, 70), mintBud(369, 108),
    ]),
    bed('glass-mosaic', 'Glasmosaik', 5, [amber, violet], [
      violetBud(158, 265), mintRing(138, 170), mintBud(117, 74),
      amberBud(218, 171), amberBud(296, 164), risingMirror(87, 275),
      violetBud(328, 402), violetBud(302, 344),
    ], [wall(250, 114, 14, 99), wall(229, 438, 79, 13)]),
  ]),
];

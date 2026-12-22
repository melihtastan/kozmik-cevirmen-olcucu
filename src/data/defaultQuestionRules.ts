import type { ExpectedRulesDoc } from '@/types/schema';

/**
 * Varsayılan yöneticiye özel beklenen format kuralları (`question_rules`).
 *
 * GÜVENLİK: Bu dosya YALNIZCA yönetici katmanında (`src/lib/adminRepository.ts`)
 * import edilir. Aday portalında veya `submissionRepository.ts` içinde ASLA import edilmez.
 */
export const DEFAULT_QUESTION_RULES: ExpectedRulesDoc[] = [
  /* ==========================================================================
   * BÖLÜM 3 — Kademeli Çeviri Kuralları
   * ========================================================================== */
  {
    question_id: 'q-t1-groot',
    expected_block_count: 6,
    block_tolerance: 1,
    requires_bold: false,
    requires_italic: false,
    requires_bold_italic: true,
    expected_colors: [],
    expected_tags: [],
    has_background_text: true,
    has_omission_trap: true,
    has_visual_context_trap: false,
    internal_checklist_note:
      '4 konuşma balonu ("I AM GROOT?" / Rocket’in Wookiee repliği / "I AM GROOT!" / "WHY WOULD I BE THE WOOKIEE?" — buradaki "I" kalın-italik). Ayrıca 2 çevresel metin var: pizza kutusundaki "FREDDY\'S PIZZARIA" ve en alttaki not "✓ WATCH CAROL\'S MOVIE". Aday bunları da yakalamalı ve Groot’un iki satırını da doğal bir karşılıkla (ör. "Ben Groot’um") tonlayarak korumalı.',
  },
  {
    question_id: 'q-t2-throne',
    expected_block_count: 5,
    block_tolerance: 1,
    requires_bold: false,
    requires_italic: false,
    requires_bold_italic: true,
    expected_colors: ['#F59E0B'],
    expected_tags: [],
    has_background_text: false,
    has_omission_trap: false,
    has_visual_context_trap: true,
    internal_checklist_note:
      '5 balon: Deadpool’un 3 sarı balonu (#F59E0B ile ayrılması artı puan) ve Spider-Man’in 2 beyaz balonu. "number two" hem "iki numaralı adamım" hem klozet/tuvalet esprisi (çift anlam!). "YOU KNOW NOTHING, JON SNOW!" göndermesi ve Spider-Man’in "LITERAL" kelimesindeki kalın-italik vurgu ile Deadpool’un 4. duvarı kıran "panellerin maliyeti" esprisi kontrol edilmeli.',
  },
  {
    question_id: 'q-t3-batman',
    expected_block_count: 6,
    block_tolerance: 1,
    requires_bold: false,
    requires_italic: false,
    requires_bold_italic: false,
    expected_colors: [],
    expected_tags: [],
    has_background_text: false,
    has_omission_trap: false,
    has_visual_context_trap: false,
    internal_checklist_note:
      'Batman: Year One ziyafet baskını tiradı. 3 çift hâlinde 6 bölünmüş balon: (1) "LADIES. GENTLEMEN." / (2) "YOU HAVE EATEN WELL." / (3) "YOU\'VE EATEN GOTHAM\'S WEALTH. ITS SPIRIT." / (4) "YOUR FEAST IS NEARLY OVER." / (5) "FROM THIS MOMENT ON--" / (6) "--NONE OF YOU ARE SAFE." Bölünmüş balon akışı, tire bağlantısı ve ağır/tehditkâr edebî ton aranır.',
  },
  {
    question_id: 'q-t3-ironman',
    expected_block_count: 4,
    block_tolerance: 1,
    requires_bold: false,
    requires_italic: false,
    requires_bold_italic: false,
    expected_colors: [],
    expected_tags: [],
    has_background_text: true,
    has_omission_trap: true,
    has_visual_context_trap: true,
    internal_checklist_note:
      'Yüksek atlama ve görsel bağlam tuzağı! Panel 1’de konuşma balonu yoktur ama kapı tabelasında "SURGERY 03" ve balonlarda "Get Well SOON" yazar. Panel 2’de mezarlıkta pembe balonlarda "HAPPY MOTHER\'S DAY" ve konuşma balonunda "HAPPY MOTHER\'S DAY, MOM." yer alır. Adayın sessiz dramatik geçişi görüp balon/tabela metinlerini eksiksiz aktarması beklenir.',
  },
  {
    question_id: 'q-t4-jargon',
    expected_block_count: 6,
    block_tolerance: 1,
    requires_bold: true,
    requires_italic: true,
    requires_bold_italic: true,
    expected_colors: ['#EF4444', '#3B82F6'],
    expected_tags: [],
    has_background_text: true,
    has_omission_trap: true,
    has_visual_context_trap: true,
    internal_checklist_note:
      'Tier 4 kapsamlı jargon & format testi: (1) Monitörde arka plan metni "TIMELINE DRIFT: 0.04%", (2) Bölünmüş balon A’da kırmızı kalın (#EF4444) "RETROACTIVE" ve kalın-italik "NULL AND VOID", (3) Bölünmüş balon B "--UNLESS YOUR VARIANT WAIVES CAUSAL SOVEREIGNTY.", (4) Panel 2’de mavi kalın (#3B82F6) "ONTOLOGICAL", (5) Ses efekti "KRRZZT", (6) İtalik anlatıcı kutusu "...A paradox cannot sign its own pardon." Hukuk/bilimkurgu/felsefe terim tutarlılığı kritik.',
  },

  /* ==========================================================================
   * BÖLÜM 4 — Devamlılık & Redaksiyon Kuralları
   * ========================================================================== */
  {
    question_id: 'q-s4-gwenpool',
    expected_block_count: 6,
    block_tolerance: 1,
    requires_bold: false,
    requires_italic: false,
    requires_bold_italic: true,
    expected_colors: ['#F59E0B'],
    expected_tags: [],
    has_background_text: false,
    has_omission_trap: false,
    has_visual_context_trap: true,
    internal_checklist_note:
      'Ardışık 2 görsel (4 panel), toplam 6 balon: Görsel 1’de Deadpool’un 2 sarı balonu ("GWEN" ve "AM" kalın-italik!). Görsel 2’de Gwenpool’un 2 pembe balonu ("ONLY IN YOUR FANFIC, WADE." ve "WAY" kalın-italik içeren çıkış repliği) ile Deadpool’un 2 sarı balonu ("MOM?" ve sivri "ACK!"). Karakterlerin balon rengi veya konuşmacı ayrımı ile "book / fanfic" meta devamlılığı korunmalı.',
  },
  {
    question_id: 'q-s4-avengers',
    expected_block_count: 5,
    block_tolerance: 1,
    requires_bold: false,
    requires_italic: false,
    requires_bold_italic: false,
    expected_colors: [],
    expected_tags: [],
    has_background_text: false,
    has_omission_trap: false,
    has_visual_context_trap: true,
    internal_checklist_note:
      'Ardışık 2 görsel, toplam 5 balon: Görsel 1’de Iron Fist ("WHO\'S THE WOLVERINE THEY GOT?"), Luke Cage ("ANYONE YOU KNOW?"), Wolverine ("IT\'S MY KID."). Görsel 2’de Spider-Man ("YOU\'VE HAD SEX?") ve Iron Fist ("DO WE NEED TO GO IN THERE AND SAVE HIM?"). İkinci görselde konuşanların yüz ifadeleri ve "him" zamirinin Wolverine’in oğluna işaret ettiği görsel bağlamdan doğru çözülmeli.',
  },
  {
    question_id: 'q-s4-redaction',
    expected_block_count: 9,
    block_tolerance: 2,
    requires_bold: false,
    requires_italic: false,
    requires_bold_italic: false,
    expected_colors: [],
    expected_tags: [],
    has_background_text: false,
    has_omission_trap: true,
    has_visual_context_trap: false,
    internal_checklist_note:
      'Redaksiyon: Adaya verilen kasıtlı ruhsuz taslakta 3 SFX tamamen atlanmış! Beklenen yapı: 1 anlatıcı kutusu ("...FARKLI."), 3 ses efekti (SMACK / SMACK / PACK için Türkçe ses efekti kararları veya özgün hâli), 4 sarı Deadpool balonu (HEY! / OW! / MY GOITER! / SERIOUSLY, WEDNESDAYS... + AM I RIGHT?). Çeviri kokan "Cidden, Çarşambalar... haklı değil miyim?" cümlesinin doğal çizgi roman mizahına kavuşması beklenir.',
  },
];

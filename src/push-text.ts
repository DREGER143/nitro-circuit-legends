// Player text of the review, social and monetization pushes in every PlayDrop language. The host names the language
// (`sdk.host.language`); a page opened without PlayDrop uses the browser's. A missing language falls back to its
// base code, then to English.

export interface ShareResult { title: string | null; place: number; time: string }
export interface PushText {
  share: string; shareHelp: string;
  invite: string; inviteHelp: string;
  turbo: string; turboHelp: string; turboReady: string;
  pack: string; packHelp: string; packReady: string;
  credits: (n: number) => string;
  noAd: string; adClosed: string; cancelled: string; shopUnavailable: string;
  unranked: string;
  /** `{place}` and `{time}` are filled in. */
  result: string;
}

const en: PushText = {
  share: 'Share result', shareHelp: 'Send this finish to friends',
  invite: 'Race friends', inviteHelp: 'Invite friends to the next race',
  turbo: 'Turbo start', turboHelp: 'Ad · a perfect launch in your next race (unranked)',
  turboReady: 'Turbo start ready for your next race',
  pack: 'Turbo pack', packHelp: 'A longer turbo launch in your next race (unranked)', packReady: 'Turbo pack ready for your next race',
  credits: n => n + ' credits',
  noAd: 'No ad right now. Racing again is free.', adClosed: 'Ad closed early. Racing again is free.',
  cancelled: 'Purchase cancelled. Racing again is free.', shopUnavailable: 'Shop unavailable. Racing again is free.',
  unranked: 'Turbo race · unranked',
  result: 'Finished P{place} in {time}',
};

export const pushText: Record<string, PushText> = {
  en,
  fr: {
    share: 'Partager le résultat', shareHelp: 'Envoyez cette arrivée à vos amis',
    invite: 'Courir entre amis', inviteHelp: 'Invitez des amis à la prochaine course',
    turbo: 'Départ turbo', turboHelp: 'Pub · un départ parfait à la prochaine course (hors classement)',
    turboReady: 'Départ turbo prêt pour la prochaine course',
    pack: 'Pack turbo', packHelp: 'Un départ turbo plus long à la prochaine course (hors classement)', packReady: 'Pack turbo prêt pour la prochaine course',
    credits: n => n + ' crédits',
    noAd: 'Pas de pub pour le moment. Rejouer est gratuit.', adClosed: 'Pub fermée trop tôt. Rejouer est gratuit.',
    cancelled: 'Achat annulé. Rejouer est gratuit.', shopUnavailable: 'Boutique indisponible. Rejouer est gratuit.',
    unranked: 'Course turbo · hors classement',
    result: 'Arrivé P{place} en {time}',
  },
  de: {
    share: 'Ergebnis teilen', shareHelp: 'Schick dieses Ergebnis an Freunde',
    invite: 'Mit Freunden fahren', inviteHelp: 'Lade Freunde zum nächsten Rennen ein',
    turbo: 'Turbostart', turboHelp: 'Werbung · perfekter Start im nächsten Rennen (ohne Wertung)',
    turboReady: 'Turbostart bereit fürs nächste Rennen',
    pack: 'Turbopaket', packHelp: 'Ein längerer Turbostart im nächsten Rennen (ohne Wertung)', packReady: 'Turbopaket bereit fürs nächste Rennen',
    credits: n => n + ' Credits',
    noAd: 'Gerade keine Werbung. Nochmal fahren ist gratis.', adClosed: 'Werbung zu früh geschlossen. Nochmal fahren ist gratis.',
    cancelled: 'Kauf abgebrochen. Nochmal fahren ist gratis.', shopUnavailable: 'Shop nicht verfügbar. Nochmal fahren ist gratis.',
    unranked: 'Turborennen · ohne Wertung',
    result: 'Ziel als P{place} in {time}',
  },
  ja: {
    share: '結果をシェア', shareHelp: 'このゴールを友だちに送る',
    invite: '友だちとレース', inviteHelp: '次のレースに友だちを招待',
    turbo: 'ターボスタート', turboHelp: '広告 · 次のレースで完璧なスタート（ランキング対象外）',
    turboReady: '次のレースでターボスタート',
    pack: 'ターボパック', packHelp: '次のレースで長めのターボスタート（ランキング対象外）', packReady: '次のレースでターボパック',
    credits: n => n + ' クレジット',
    noAd: '今は広告がありません。もう一度走るのは無料です。', adClosed: '広告が途中で閉じられました。もう一度走るのは無料です。',
    cancelled: '購入をキャンセルしました。もう一度走るのは無料です。', shopUnavailable: 'ショップは利用できません。もう一度走るのは無料です。',
    unranked: 'ターボレース · ランキング対象外',
    result: '{time} で P{place} フィニッシュ',
  },
  ko: {
    share: '결과 공유', shareHelp: '이 기록을 친구에게 보내기',
    invite: '친구와 레이스', inviteHelp: '다음 레이스에 친구 초대',
    turbo: '터보 스타트', turboHelp: '광고 · 다음 레이스에서 완벽한 출발 (순위 제외)',
    turboReady: '다음 레이스 터보 스타트 준비 완료',
    pack: '터보 팩', packHelp: '다음 레이스에서 더 긴 터보 출발 (순위 제외)', packReady: '다음 레이스 터보 팩 준비 완료',
    credits: n => n + ' 크레딧',
    noAd: '지금은 광고가 없어요. 다시 달리기는 무료예요.', adClosed: '광고가 일찍 닫혔어요. 다시 달리기는 무료예요.',
    cancelled: '구매가 취소됐어요. 다시 달리기는 무료예요.', shopUnavailable: '상점을 쓸 수 없어요. 다시 달리기는 무료예요.',
    unranked: '터보 레이스 · 순위 제외',
    result: '{time}에 P{place} 완주',
  },
  es: {
    share: 'Compartir resultado', shareHelp: 'Envía esta llegada a tus amigos',
    invite: 'Correr con amigos', inviteHelp: 'Invita a amigos a la próxima carrera',
    turbo: 'Salida turbo', turboHelp: 'Anuncio · una salida perfecta en la próxima carrera (sin clasificar)',
    turboReady: 'Salida turbo lista para la próxima carrera',
    pack: 'Pack turbo', packHelp: 'Una salida turbo más larga en la próxima carrera (sin clasificar)', packReady: 'Pack turbo listo para la próxima carrera',
    credits: n => n + ' créditos',
    noAd: 'No hay anuncio ahora. Volver a correr es gratis.', adClosed: 'Anuncio cerrado antes de tiempo. Volver a correr es gratis.',
    cancelled: 'Compra cancelada. Volver a correr es gratis.', shopUnavailable: 'Tienda no disponible. Volver a correr es gratis.',
    unranked: 'Carrera turbo · sin clasificar',
    result: 'Llegada P{place} en {time}',
  },
  'pt-BR': {
    share: 'Compartilhar resultado', shareHelp: 'Envie esta chegada aos amigos',
    invite: 'Correr com amigos', inviteHelp: 'Convide amigos para a próxima corrida',
    turbo: 'Largada turbo', turboHelp: 'Anúncio · largada perfeita na próxima corrida (fora do ranking)',
    turboReady: 'Largada turbo pronta para a próxima corrida',
    pack: 'Pacote turbo', packHelp: 'Uma largada turbo mais longa na próxima corrida (fora do ranking)', packReady: 'Pacote turbo pronto para a próxima corrida',
    credits: n => n + ' créditos',
    noAd: 'Sem anúncio agora. Correr de novo é grátis.', adClosed: 'Anúncio fechado antes do fim. Correr de novo é grátis.',
    cancelled: 'Compra cancelada. Correr de novo é grátis.', shopUnavailable: 'Loja indisponível. Correr de novo é grátis.',
    unranked: 'Corrida turbo · fora do ranking',
    result: 'Chegou em P{place} em {time}',
  },
  id: {
    share: 'Bagikan hasil', shareHelp: 'Kirim hasil finis ini ke teman',
    invite: 'Balapan bareng teman', inviteHelp: 'Undang teman ke balapan berikutnya',
    turbo: 'Start turbo', turboHelp: 'Iklan · start sempurna di balapan berikutnya (tanpa peringkat)',
    turboReady: 'Start turbo siap untuk balapan berikutnya',
    pack: 'Paket turbo', packHelp: 'Start turbo lebih lama di balapan berikutnya (tanpa peringkat)', packReady: 'Paket turbo siap untuk balapan berikutnya',
    credits: n => n + ' kredit',
    noAd: 'Belum ada iklan. Balapan lagi gratis.', adClosed: 'Iklan ditutup lebih awal. Balapan lagi gratis.',
    cancelled: 'Pembelian dibatalkan. Balapan lagi gratis.', shopUnavailable: 'Toko tidak tersedia. Balapan lagi gratis.',
    unranked: 'Balapan turbo · tanpa peringkat',
    result: 'Finis P{place} dalam {time}',
  },
  'zh-Hant': {
    share: '分享成績', shareHelp: '把這次完賽傳給朋友',
    invite: '和朋友比賽', inviteHelp: '邀請朋友參加下一場比賽',
    turbo: '渦輪起步', turboHelp: '廣告 · 下一場完美起步（不計排名）',
    turboReady: '下一場的渦輪起步已就緒',
    pack: '渦輪包', packHelp: '下一場更長的渦輪起步（不計排名）', packReady: '下一場的渦輪包已就緒',
    credits: n => n + ' 點數',
    noAd: '目前沒有廣告。再跑一次免費。', adClosed: '廣告提早關閉。再跑一次免費。',
    cancelled: '已取消購買。再跑一次免費。', shopUnavailable: '商店無法使用。再跑一次免費。',
    unranked: '渦輪比賽 · 不計排名',
    result: '以 {time} 獲得 P{place}',
  },
  'zh-Hans': {
    share: '分享成绩', shareHelp: '把这次完赛发给朋友',
    invite: '和朋友比赛', inviteHelp: '邀请朋友参加下一场比赛',
    turbo: '涡轮起步', turboHelp: '广告 · 下一场完美起步（不计排名）',
    turboReady: '下一场的涡轮起步已就绪',
    pack: '涡轮包', packHelp: '下一场更长的涡轮起步（不计排名）', packReady: '下一场的涡轮包已就绪',
    credits: n => n + ' 积分',
    noAd: '暂时没有广告。再跑一次免费。', adClosed: '广告提前关闭。再跑一次免费。',
    cancelled: '已取消购买。再跑一次免费。', shopUnavailable: '商店不可用。再跑一次免费。',
    unranked: '涡轮比赛 · 不计排名',
    result: '以 {time} 获得 P{place}',
  },
  it: {
    share: 'Condividi risultato', shareHelp: 'Invia questo arrivo agli amici',
    invite: 'Corri con gli amici', inviteHelp: 'Invita amici alla prossima gara',
    turbo: 'Partenza turbo', turboHelp: 'Annuncio · partenza perfetta nella prossima gara (fuori classifica)',
    turboReady: 'Partenza turbo pronta per la prossima gara',
    pack: 'Pacchetto turbo', packHelp: 'Una partenza turbo più lunga nella prossima gara (fuori classifica)', packReady: 'Pacchetto turbo pronto per la prossima gara',
    credits: n => n + ' crediti',
    noAd: 'Nessun annuncio ora. Correre di nuovo è gratis.', adClosed: 'Annuncio chiuso in anticipo. Correre di nuovo è gratis.',
    cancelled: 'Acquisto annullato. Correre di nuovo è gratis.', shopUnavailable: 'Negozio non disponibile. Correre di nuovo è gratis.',
    unranked: 'Gara turbo · fuori classifica',
    result: 'Arrivato P{place} in {time}',
  },
  pl: {
    share: 'Udostępnij wynik', shareHelp: 'Wyślij ten wynik znajomym',
    invite: 'Ścigaj się ze znajomymi', inviteHelp: 'Zaproś znajomych do następnego wyścigu',
    turbo: 'Start turbo', turboHelp: 'Reklama · idealny start w następnym wyścigu (poza rankingiem)',
    turboReady: 'Start turbo gotowy na następny wyścig',
    pack: 'Pakiet turbo', packHelp: 'Dłuższy start turbo w następnym wyścigu (poza rankingiem)', packReady: 'Pakiet turbo gotowy na następny wyścig',
    credits: n => n + ' kredytów',
    noAd: 'Teraz brak reklamy. Kolejny wyścig jest darmowy.', adClosed: 'Reklama zamknięta wcześniej. Kolejny wyścig jest darmowy.',
    cancelled: 'Zakup anulowany. Kolejny wyścig jest darmowy.', shopUnavailable: 'Sklep niedostępny. Kolejny wyścig jest darmowy.',
    unranked: 'Wyścig turbo · poza rankingiem',
    result: 'Meta na P{place} w {time}',
  },
  nl: {
    share: 'Resultaat delen', shareHelp: 'Stuur deze finish naar vrienden',
    invite: 'Race met vrienden', inviteHelp: 'Nodig vrienden uit voor de volgende race',
    turbo: 'Turbostart', turboHelp: 'Advertentie · perfecte start in je volgende race (niet gerangschikt)',
    turboReady: 'Turbostart klaar voor je volgende race',
    pack: 'Turbopakket', packHelp: 'Een langere turbostart in je volgende race (niet gerangschikt)', packReady: 'Turbopakket klaar voor je volgende race',
    credits: n => n + ' credits',
    noAd: 'Nu geen advertentie. Opnieuw racen is gratis.', adClosed: 'Advertentie te vroeg gesloten. Opnieuw racen is gratis.',
    cancelled: 'Aankoop geannuleerd. Opnieuw racen is gratis.', shopUnavailable: 'Winkel niet beschikbaar. Opnieuw racen is gratis.',
    unranked: 'Turborace · niet gerangschikt',
    result: 'Finish als P{place} in {time}',
  },
  sv: {
    share: 'Dela resultat', shareHelp: 'Skicka den här målgången till vänner',
    invite: 'Tävla med vänner', inviteHelp: 'Bjud in vänner till nästa lopp',
    turbo: 'Turbostart', turboHelp: 'Annons · perfekt start i nästa lopp (utan ranking)',
    turboReady: 'Turbostart redo för nästa lopp',
    pack: 'Turbopaket', packHelp: 'En längre turbostart i nästa lopp (utan ranking)', packReady: 'Turbopaket redo för nästa lopp',
    credits: n => n + ' krediter',
    noAd: 'Ingen annons just nu. Att köra igen är gratis.', adClosed: 'Annonsen stängdes tidigt. Att köra igen är gratis.',
    cancelled: 'Köpet avbröts. Att köra igen är gratis.', shopUnavailable: 'Butiken är inte tillgänglig. Att köra igen är gratis.',
    unranked: 'Turbolopp · utan ranking',
    result: 'I mål som P{place} på {time}',
  },
  nb: {
    share: 'Del resultat', shareHelp: 'Send denne målgangen til venner',
    invite: 'Kjør med venner', inviteHelp: 'Inviter venner til neste løp',
    turbo: 'Turbostart', turboHelp: 'Annonse · perfekt start i neste løp (uten rangering)',
    turboReady: 'Turbostart klar for neste løp',
    pack: 'Turbopakke', packHelp: 'En lengre turbostart i neste løp (uten rangering)', packReady: 'Turbopakke klar for neste løp',
    credits: n => n + ' kreditter',
    noAd: 'Ingen annonse nå. Å kjøre igjen er gratis.', adClosed: 'Annonsen ble lukket tidlig. Å kjøre igjen er gratis.',
    cancelled: 'Kjøpet ble avbrutt. Å kjøre igjen er gratis.', shopUnavailable: 'Butikken er utilgjengelig. Å kjøre igjen er gratis.',
    unranked: 'Turboløp · uten rangering',
    result: 'I mål som P{place} på {time}',
  },
  fi: {
    share: 'Jaa tulos', shareHelp: 'Lähetä tämä maaliintulo ystäville',
    invite: 'Kisaa ystävien kanssa', inviteHelp: 'Kutsu ystäviä seuraavaan kisaan',
    turbo: 'Turbolähtö', turboHelp: 'Mainos · täydellinen lähtö seuraavassa kisassa (ei rankingia)',
    turboReady: 'Turbolähtö valmiina seuraavaan kisaan',
    pack: 'Turbopaketti', packHelp: 'Pidempi turbolähtö seuraavassa kisassa (ei rankingia)', packReady: 'Turbopaketti valmiina seuraavaan kisaan',
    credits: n => n + ' krediittiä',
    noAd: 'Ei mainosta nyt. Uusi kisa on ilmainen.', adClosed: 'Mainos suljettiin kesken. Uusi kisa on ilmainen.',
    cancelled: 'Osto peruttiin. Uusi kisa on ilmainen.', shopUnavailable: 'Kauppa ei ole käytettävissä. Uusi kisa on ilmainen.',
    unranked: 'Turbokisa · ei rankingia',
    result: 'Maalissa P{place} ajalla {time}',
  },
  tr: {
    share: 'Sonucu paylaş', shareHelp: 'Bu bitişi arkadaşlarına gönder',
    invite: 'Arkadaşlarla yarış', inviteHelp: 'Arkadaşlarını sonraki yarışa davet et',
    turbo: 'Turbo kalkış', turboHelp: 'Reklam · sonraki yarışta kusursuz kalkış (sıralama dışı)',
    turboReady: 'Turbo kalkış sonraki yarış için hazır',
    pack: 'Turbo paketi', packHelp: 'Sonraki yarışta daha uzun turbo kalkış (sıralama dışı)', packReady: 'Turbo paketi sonraki yarış için hazır',
    credits: n => n + ' kredi',
    noAd: 'Şu an reklam yok. Yeniden yarışmak ücretsiz.', adClosed: 'Reklam erken kapandı. Yeniden yarışmak ücretsiz.',
    cancelled: 'Satın alma iptal edildi. Yeniden yarışmak ücretsiz.', shopUnavailable: 'Mağaza kullanılamıyor. Yeniden yarışmak ücretsiz.',
    unranked: 'Turbo yarış · sıralama dışı',
    result: '{time} ile P{place} bitirdi',
  },
  th: {
    share: 'แชร์ผลการแข่ง', shareHelp: 'ส่งผลเข้าเส้นชัยนี้ให้เพื่อน',
    invite: 'แข่งกับเพื่อน', inviteHelp: 'ชวนเพื่อนมาแข่งรอบถัดไป',
    turbo: 'สตาร์ทเทอร์โบ', turboHelp: 'โฆษณา · ออกตัวสมบูรณ์แบบในรอบถัดไป (ไม่นับอันดับ)',
    turboReady: 'สตาร์ทเทอร์โบพร้อมสำหรับรอบถัดไป',
    pack: 'แพ็กเทอร์โบ', packHelp: 'ออกตัวเทอร์โบนานขึ้นในรอบถัดไป (ไม่นับอันดับ)', packReady: 'แพ็กเทอร์โบพร้อมสำหรับรอบถัดไป',
    credits: n => n + ' เครดิต',
    noAd: 'ตอนนี้ไม่มีโฆษณา แข่งอีกครั้งได้ฟรี', adClosed: 'ปิดโฆษณาก่อนจบ แข่งอีกครั้งได้ฟรี',
    cancelled: 'ยกเลิกการซื้อแล้ว แข่งอีกครั้งได้ฟรี', shopUnavailable: 'ร้านค้าไม่พร้อมใช้งาน แข่งอีกครั้งได้ฟรี',
    unranked: 'รอบเทอร์โบ · ไม่นับอันดับ',
    result: 'เข้าเส้นชัย P{place} ใน {time}',
  },
  vi: {
    share: 'Chia sẻ kết quả', shareHelp: 'Gửi lần về đích này cho bạn bè',
    invite: 'Đua cùng bạn bè', inviteHelp: 'Mời bạn bè vào cuộc đua tiếp theo',
    turbo: 'Xuất phát turbo', turboHelp: 'Quảng cáo · xuất phát hoàn hảo ở cuộc đua sau (không xếp hạng)',
    turboReady: 'Xuất phát turbo sẵn sàng cho cuộc đua sau',
    pack: 'Gói turbo', packHelp: 'Xuất phát turbo dài hơn ở cuộc đua sau (không xếp hạng)', packReady: 'Gói turbo sẵn sàng cho cuộc đua sau',
    credits: n => n + ' tín dụng',
    noAd: 'Hiện chưa có quảng cáo. Đua lại miễn phí.', adClosed: 'Quảng cáo đã đóng sớm. Đua lại miễn phí.',
    cancelled: 'Đã hủy mua. Đua lại miễn phí.', shopUnavailable: 'Cửa hàng không khả dụng. Đua lại miễn phí.',
    unranked: 'Cuộc đua turbo · không xếp hạng',
    result: 'Về đích P{place} trong {time}',
  },
  ar: {
    share: 'شارك النتيجة', shareHelp: 'أرسل هذا الوصول إلى أصدقائك',
    invite: 'سابق أصدقاءك', inviteHelp: 'ادعُ أصدقاءك إلى السباق التالي',
    turbo: 'انطلاقة توربو', turboHelp: 'إعلان · انطلاقة مثالية في سباقك التالي (خارج الترتيب)',
    turboReady: 'انطلاقة توربو جاهزة لسباقك التالي',
    pack: 'حزمة توربو', packHelp: 'انطلاقة توربو أطول في سباقك التالي (خارج الترتيب)', packReady: 'حزمة توربو جاهزة لسباقك التالي',
    credits: n => n + ' رصيد',
    noAd: 'لا يوجد إعلان الآن. السباق مجددًا مجاني.', adClosed: 'أُغلق الإعلان مبكرًا. السباق مجددًا مجاني.',
    cancelled: 'أُلغي الشراء. السباق مجددًا مجاني.', shopUnavailable: 'المتجر غير متاح. السباق مجددًا مجاني.',
    unranked: 'سباق توربو · خارج الترتيب',
    result: 'وصل P{place} في {time}',
  },
};

/** The language PlayDrop names for this player (`language`, else the older `locale`); the browser's without PlayDrop. */
export function pushLanguage(sdk: { host?: { language?: string; locale?: string } } | null | undefined): string {
  let tag: unknown;
  if (sdk?.host) {
    try { tag = sdk.host.language; } catch { /* An older host names only its locale. */ }
    if (typeof tag !== 'string') try { tag = sdk.host.locale; } catch { /* A host that names no language plays in English. */ }
  } else tag = globalThis.navigator?.language;
  const wanted = String(tag ?? 'en').toLowerCase(), ids = Object.keys(pushText);
  // Chinese without a script: Taiwan, Hong Kong and Macau read Traditional, everyone else Simplified.
  const chinese = /^zh-(tw|hk|mo)/.test(wanted) ? 'zh-Hant' : wanted.startsWith('zh') ? 'zh-Hans' : null;
  return ids.find(id => id.toLowerCase() === wanted) ?? chinese ?? ids.find(id => id.toLowerCase() === wanted.split('-')[0]) ?? 'en';
}

export const playerText = (sdk: Parameters<typeof pushLanguage>[0]) => pushText[pushLanguage(sdk)];

export function shareText(t: PushText, { title, place, time }: ShareResult) {
  return (title ? title + ': ' : '') + t.result.replace('{place}', String(place)).replace('{time}', time);
}

/**
 * Az Edző-jelvények számai: a két nézetváltó gombé és az összegük, amit a
 * fejléc üzenet gombja mutat.
 */
export function coachBadgeCounts(coachData, panel) {
  const client =
    coachData.invites.length + (coachData.planOffers?.length ?? 0) + (coachData.coach?.unread ?? 0);
  const manager = panel.athletes.reduce((sum, athlete) => sum + athlete.unread, 0);
  return { client, manager, total: client + manager };
}

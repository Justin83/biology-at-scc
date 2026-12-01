-- Math & Science Club: a Dirty Santa sign-up, and the Holiday Party uses it.
--
-- Apply as migration "club_v11" after 010_club_event_signup_open.sql, and only once the
-- pages that know the 'santa' type are live: older pages treat a type they don't know as
-- food, and the database would refuse their sign-ups for the party ('bad_slot').
-- (Justin asked, 2026-12-01: the holiday flyer asks people to sign up for Dirty Santa
-- instead of food, so the sign-up it opens has to match.)
--   * events.signup_kind can also be 'santa' (Dirty Santa, a gift exchange). It works like
--     'going': a name and an optional note, no item, one "Playing" list that closes when
--     full if an officer sets a number. club_signup, club_signup_update and
--     club.slot_full already treat every type except 'food' this way, so no function
--     changes.
--   * The December 3 Holiday Party's sign-up changes from food to Dirty Santa. Its title,
--     food theme and details (the potluck) stay. The officers' note above the sign-up
--     ("Bring whatever dish you would like!") was for the food sign-up, so it is cleared;
--     any other note stays.
--   * The party is left as it is if anyone has already signed up for it, so nobody's dish
--     disappears from the list. Check the party after applying this.

alter table club.events drop constraint if exists events_signup_kind_check;
alter table club.events add constraint events_signup_kind_check
  check (signup_kind in ('food', 'work', 'going', 'santa'));
comment on column club.events.signup_kind is
  'What people sign up for: food (bring food), work (volunteer shifts or roles), going (who''s going, e.g. a trip), santa (Dirty Santa gift exchange).';

update club.events e
   set signup_kind = 'santa', slots = '[{"label": "Playing", "needed": null}]'::jsonb,
       signup_note = nullif(e.signup_note, 'Bring whatever dish you would like!'), updated_at = now()
 where e.starts_on = '2026-12-03' and e.title = 'Math and Science Club Holiday Party'
   and e.signup_kind = 'food'
   and not exists (select 1 from club.signups s where s.event_id = e.id);

-- Rollback: in Officer tools, set every Dirty Santa event's sign-up to another type (for
-- the Holiday Party: Bring food, with its note back if wanted; Dirty Santa sign-ups have
-- no dish, so remove them first), then
--   alter table club.events drop constraint events_signup_kind_check;
--   alter table club.events add constraint events_signup_kind_check
--     check (signup_kind in ('food', 'work', 'going'));

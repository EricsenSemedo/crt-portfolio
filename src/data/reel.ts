/** The projects the room's middle TV cycles through, in order. */
const REEL_PROJECTS = ["pullworth", "heros-quest", "toonsync", "physics-grab", "derma", "dont-get-caught", "shadi", "grow-your-plant"];

/** Small copies cut to that TV's screen by scripts/make-room-reel.sh; project pages keep the full pictures. */
export const reelStills = REEL_PROJECTS.map((id) => `${import.meta.env.BASE_URL}room/reel/${id}.webp`);

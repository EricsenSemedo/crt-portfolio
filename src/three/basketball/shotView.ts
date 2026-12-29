/**
 * The yaw that shows the hoop to someone about to shoot. Unchanged when it is already in view, and
 * never past the room's own limit. Angles in radians; positive turns right.
 */
export function getShotYaw(yaw: number, hoopAngle: number, halfView: number, limit: number) {
  if (Math.abs(hoopAngle - yaw) < halfView * 0.8) return yaw;
  const turned = hoopAngle - Math.sign(hoopAngle - yaw) * halfView * 0.55;
  return Math.min(Math.max(turned, -limit), limit);
}

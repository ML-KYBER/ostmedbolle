import * as THREE from '../../assets/three/three.module.min.js';
import { smooth } from '../../assets/js/core/easing.js';
import { sliceHeight } from './cheese.js';
import { bunForm, faceOf } from './shape.js';

const LID_NORMAL = new THREE.Vector3(-0.3, 0.74, 0.6).normalize();
const DOWN = new THREE.Vector3(0, -1, 0);
const CLOSED = new THREE.Quaternion();
const LEANING = new THREE.Quaternion().setFromUnitVectors(DOWN, LID_NORMAL);
const LID_REACH = Math.sqrt(1 - LID_NORMAL.y ** 2);

const placeLid = ({ lidPivot, lidShadow }, face, open) => {
  const ease = smooth(open);
  const rest = face.radius * LID_REACH + 0.02;
  lidPivot.quaternion.slerpQuaternions(CLOSED, LEANING, ease);
  lidPivot.position.set(
    face.radius * 0.66 * ease,
    face.y + (rest - face.y) * ease + Math.sin(Math.PI * ease) * 0.35,
    -face.radius * 0.62 * ease,
  );
  lidShadow.visible = ease > 0.3;
  lidShadow.scale.set(face.radius * 0.92, 1, face.radius * 0.6);
  lidShadow.position.x = lidPivot.position.x + face.radius * 0.2;
  lidShadow.position.z = lidPivot.position.z + face.radius * 0.36;
};

const shapeBody = (parts, form, face, open) => {
  const isSplit = open > 0.001;
  parts.whole.mesh.visible = !isSplit;
  parts.bottom.mesh.visible = isSplit;
  parts.lidPivot.visible = isSplit;
  if (!isSplit) {
    parts.whole.shape(form);
    parts.lidShadow.visible = false;
    return;
  }
  parts.bottom.shape(form);
  parts.lid.shape(form);
  placeLid(parts, face, open);
};

const placeSeeds = ({ seeds, lid, whole }, doughId, form, isSplit) => {
  seeds.mesh.visible = doughId === 'fuldkorn';
  if (!seeds.mesh.visible) return;
  const host = isSplit ? lid.mesh : whole.mesh;
  if (seeds.mesh.parent !== host) host.add(seeds.mesh);
  seeds.place(form, isSplit);
};

const placeShadow = ({ shadow }, form) => {
  shadow.scale.set(form.radius * 1.02, 1, form.radius * 0.94);
  shadow.position.x = form.radius * 0.16;
  shadow.position.z = form.radius * 0.14;
};

const placeCheese = ({ cheese }, { ids, now, layers }, { form, face, isWhole, base, radius }) => {
  cheese.mesh.visible = layers.cheese > 0.01;
  if (!cheese.mesh.visible) return;
  cheese.shape({
    cheeseId: ids.cheeseId,
    mm: now.mm,
    radius: isWhole ? form.radius * 0.8 : face.radius,
    base,
    form: isWhole ? form : null,
  });
  cheese.mesh.position.set(radius * 0.07, (1 - layers.cheese) ** 2 * 0.8, -radius * 0.07);
  cheese.mesh.rotation.y = 0.32;
};

const placeToppings = ({ toppings, cheese }, { ids, now, layers }, { face, isWhole, base }) => {
  const level = base + sliceHeight(now.mm) + (isWhole ? 0.01 : 0);
  const spread = isWhole ? 0.62 : face.radius / 0.62;
  toppings.show(ids.toppingId, layers.topping, level, spread);
  toppings.group.position.x = cheese.mesh.position.x;
  toppings.group.position.z = cheese.mesh.position.z;
};

export const layOut = (parts, state) => {
  const { ids, now, layers } = state;
  const form = bunForm({
    doughId: ids.doughId,
    proof: now.proof,
    proofRange: state.proofRange,
    amount: now.amount,
    risen: now.risen,
    baked: now.baked,
  });
  const face = faceOf(form);
  const isSplit = now.open > 0.001;
  const isWhole = ids.cutId === 'hel' || !isSplit;
  shapeBody(parts, form, face, now.open);
  placeSeeds(parts, ids.doughId, form, isSplit);
  placeShadow(parts, form);
  parts.crust.paint({
    doughId: ids.doughId,
    amount: now.amount,
    baked: now.baked,
    toast: now.toast,
    butterId: parts.butter.owns(ids.butterId, isWhole) ? 'nej' : ids.butterId,
    whole: isWhole,
    buttered: layers.butter,
  });
  const base = isWhole ? form.height : face.y;
  const radius = isWhole ? form.radius * 0.72 : face.radius;
  const lift = parts.butter.shape({
    butterId: ids.butterId,
    amount: layers.butter,
    radius,
    base,
    form: isWhole ? form : null,
    soak: now.toast,
  });
  const top = { form, face, isWhole, base: base + lift, radius };
  placeCheese(parts, state, top);
  placeToppings(parts, state, top);
  parts.group.userData.form = form;
  parts.group.userData.face = { y: face.y, radius: face.radius, whole: isWhole };
  return form;
};

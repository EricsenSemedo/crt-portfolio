import { describe, expect, it } from "vitest";
import { BoxGeometry, type BufferGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Texture } from "three";
import { createPlainStreet, paintDusk } from "../createGarageExterior";

describe("the street at dusk", () => {
  function paint() {
    const street = new Group();
    const wall = new Mesh(new PlaneGeometry(4, 4), new MeshStandardMaterial({ color: "#888888" }));
    wall.name = "Doors";
    wall.position.set(0, 2, -28);
    const lawn = new Mesh(new PlaneGeometry(4, 4).rotateX(-Math.PI / 2), new MeshStandardMaterial({ color: "#888888" }));
    lawn.name = "Pole";
    lawn.position.set(0, -1.2, -24);
    const windows = new Mesh(new PlaneGeometry(1, 1), new MeshStandardMaterial({ emissiveMap: new Texture() }));
    windows.name = "LitWindows";
    windows.position.set(0, 2, -27.9);
    street.add(wall, lawn, windows);
    paintDusk(street);
    return street;
  }

  it("needs no lights: every part is painted, and parts without a picture are one mesh", () => {
    const street = paint();
    expect(street.children).toHaveLength(2);
    for (const part of street.children as Mesh[]) expect(part.material).toBeInstanceOf(MeshBasicMaterial);
    expect((street.getObjectByName("LitWindows") as Mesh<BufferGeometry, MeshBasicMaterial>).material.map).toBeInstanceOf(Texture);
  });

  it("lies in cool light, with the last sun only on the ridges", () => {
    const colors = (paint().getObjectByName("Doors") as Mesh).geometry.getAttribute("color");
    // The wall's four corners come first, then the lawn's.
    for (const corner of [0, 4]) expect(colors.getZ(corner)).toBeGreaterThan(colors.getX(corner));

    const street = new Group();
    // The middle house's roof, from its eave to its ridge.
    const roof = new Mesh(new PlaneGeometry(4, 3), new MeshStandardMaterial({ color: "#888888" }));
    roof.name = "Roofs";
    roof.position.set(2, 6.7, -31);
    street.add(roof);
    paintDusk(street);
    const slope = (street.children[0] as Mesh).geometry.getAttribute("color");
    // A plane's top corners come first.
    expect(slope.getX(0)).toBeGreaterThan(2 * slope.getZ(0));
    expect(slope.getZ(2)).toBeGreaterThan(slope.getX(2));
  });

  it("leaves out faces turned away from the garage", () => {
    const street = new Group();
    const house = new Mesh(new BoxGeometry(6, 4, 4), new MeshStandardMaterial());
    house.position.set(0, 3, -30);
    street.add(house);
    paintDusk(street);
    // Its front and its underside, out of twelve triangles.
    expect((street.children[0] as Mesh).geometry.index!.count / 3).toBeLessThanOrEqual(4);
  });

  it("has a plain ground when the model does not load", () => {
    const plain = createPlainStreet();
    expect(plain.group.children).toHaveLength(3);
    plain.dispose();
  });
});

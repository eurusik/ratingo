export const SIGNED_IN_DEVICES_PORT = Symbol('SIGNED_IN_DEVICES_PORT');

export interface ISignedInDevicesPort {
  forgetAll(userId: string): Promise<void>;
}

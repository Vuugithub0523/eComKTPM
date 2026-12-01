export type ReservationStatus = 'reserved' | 'released';

export type Reservation = Readonly<{
  orderId: string;
  variantId: string;
  quantity: number;
  status: ReservationStatus;
}>;

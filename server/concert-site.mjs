// The north lawn joins the existing park at its rear path.
export const stageSite={x:0,z:-72};
export const lawnHalfWidth=21;
export function northernLimit(x){
 return Math.abs(x-stageSite.x)<=lawnHalfWidth?stageSite.z-12:-51
}
export function southernLimit(x){
 return Math.abs(x)<=170?144:51
}
export const concertFence=[
 [-16,-8,16,-8],[-16,-8,-16,24],[16,-8,16,24],
 [-16,24,-2.5,24],[2.5,24,16,24]
];

export function streetHalfWidth(z){
 return z>=50?170:90
}

declare module "*.html?raw" {
  const content: string;
  export default content;
}

declare module "*.jpg?url" {
  const src: string;
  export default src;
}

declare module "*.png?url" {
  const src: string;
  export default src;
}

declare module "*.svg?url" {
  const src: string;
  export default src;
}

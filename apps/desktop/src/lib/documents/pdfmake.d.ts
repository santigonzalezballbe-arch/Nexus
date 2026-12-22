// Parts of pdfmake that its types leave out.
declare module "pdfmake/build/standard-fonts/*" {
  const container: object;
  export default container;
}

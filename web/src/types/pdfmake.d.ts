// pdfmake'in tarayıcı paketleri kendi tip tanımlarıyla gelmiyor; yalnızca kullandığımız kısım tanımlanır
declare module 'pdfmake/build/pdfmake' {
  const pdfMake: {
    addVirtualFileSystem(vfs: Record<string, string>): void;
    createPdf(definition: object): { download(fileName: string): Promise<void> };
  };
  export default pdfMake;
}

declare module 'pdfmake/build/vfs_fonts' {
  const vfs: Record<string, string>;
  export default vfs;
}

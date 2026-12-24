export interface MountOptions {
	onExit?: () => void;
	debug?: boolean;
	seed?: number;
	palette?: "green" | "amber";
}

export declare function mount(el: HTMLElement, opts?: MountOptions): () => void;

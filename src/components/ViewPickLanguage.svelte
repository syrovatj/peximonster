<script>
    import {push, pop, replace} from 'svelte-spa-router'

    function goToPickGame(){
        push('/pickgame/en');
    }

</script>
<div class="peximonster-img"></div>

<div class="welcome_text"><h1>Play, listen, learn!</h1></div>
<div class="vlajky">
    <button class="vlajka czech" on:click="{() => push('/pickgame/cz')}"></button>
    <button class="vlajka english" on:click="{() => push('/pickgame/en')}"></button>
    <button class="vlajka german" on:click="{() => push('/pickgame/de')}"></button>
    <button class="vlajka french" on:click="{() => push('/pickgame/fr')}"></button>
</div>
<div>
    About Peximonster
</div>